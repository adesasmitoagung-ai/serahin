import "server-only";
import { getSecret, setting } from "@/lib/secrets";

/**
 * Qwen-Audio-TTS (Alibaba Cloud Model Studio, region Singapura).
 * Dokumen: https://www.alibabacloud.com/help/en/model-studio/qwen-audio-tts-http-api
 * - Endpoint resmi: https://{WorkspaceId}.ap-southeast-1.maas.aliyuncs.com/api/v1/services/audio/tts/SpeechSynthesizer
 *   (bukan /compatible-mode/v1, itu hanya untuk chat). Workspace ID diisi di Pusat Kendali (QWEN_WORKSPACE_ID).
 * - Key sama dengan Qwen chat (QWEN_API_KEY). Tenant tidak pernah melihat key.
 * - qwen-audio-3.1-tts-flash ditagih per token (input + output); token dicatat di agent_runs.
 * - Respons non-streaming memberi URL audio yang berlaku 24 jam: langsung diunduh.
 */
export const QWEN_TTS_MODEL_DEFAULT = "qwen-audio-3.1-tts-flash";
/** Batas aman per permintaan; teks lebih panjang dipotong per kalimat lalu disambung. */
const MAX_CHARS = 500;

export class QwenQuotaError extends Error {
  constructor(message: string) { super(message); this.name = "QwenQuotaError"; }
}
export const QWEN_QUOTA_MSG = "Kuota gratis suara Qwen habis (AllocationQuota.FreeTierOnly). Matikan \"Free quota only\" di konsol Alibaba Cloud Model Studio untuk lanjut berbayar.";

export function qwenEndpoint(): string | null {
  if (process.env.QWEN_TTS_URL) return process.env.QWEN_TTS_URL;
  const ws = setting("QWEN_WORKSPACE_ID") ?? process.env.QWEN_WORKSPACE_ID;
  if (!ws || !/^[\w.-]{2,80}$/.test(ws)) return null;
  return `https://${ws}.ap-southeast-1.maas.aliyuncs.com/api/v1/services/audio/tts/SpeechSynthesizer`;
}

/** Siap dipakai bila key dan Workspace ID sudah diisi. Panggil loadPlatformConfig() lebih dulu. */
export async function qwenTtsConfigured() {
  return !!(await getSecret("QWEN_API_KEY")) && !!qwenEndpoint();
}

/** Suara pria Google (Charon, Fenrir, Orus, Puck) → suara pria Indonesia Qwen; selain itu suara wanita multibahasa. */
const MALE = /(Charon|Fenrir|Orus|Puck)$/;
export function qwenVoice(googleVoice: string, english: boolean): { voice: string; hints?: string[] } {
  if (english) return { voice: "longanhuan_v3.1" };
  return MALE.test(googleVoice) ? { voice: "qwen-audio-3.1-tts-flash-embun_id" } : { voice: "longanhuan_v3.1", hints: ["id"] };
}

const EN = new Set("the and for with you your we thank thanks please is are can will this that hello hi order".split(" "));
const ID = new Set("yang dan untuk dengan kami anda kak terima kasih bisa ini itu ada tidak sudah akan saya di ke dari silakan boleh ya".split(" "));
export function looksEnglish(text: string) {
  const w = text.toLowerCase().match(/[a-z']+/g) ?? [];
  return w.filter((x) => EN.has(x)).length > w.filter((x) => ID.has(x)).length;
}

export function splitForTts(text: string, limit = MAX_CHARS): string[] {
  const t = text.replace(/\s+/g, " ").trim();
  if (!t) return [];
  if (t.length <= limit) return [t];
  const parts: string[] = [];
  let cur = "";
  for (let s of t.split(/(?<=[.!?])\s+/)) {
    while (s.length > limit) {
      let cut = s.lastIndexOf(" ", limit);
      if (cut <= 0) cut = limit;
      parts.push(s.slice(0, cut).trim());
      s = s.slice(cut).trim();
    }
    if (cur && cur.length + s.length + 1 > limit) { parts.push(cur); cur = s; } else cur = cur ? `${cur} ${s}` : s;
  }
  if (cur) parts.push(cur);
  return parts;
}

export type QwenAudio = { chunks: Buffer[]; model: string; voice: string; inputTokens: number; outputTokens: number; chars: number };

/** Satu permintaan per potongan teks. format "wav" (Studio, butuh durasi pasti) atau "mp3" (pesan suara). */
export async function qwenSynthesize(text: string, googleVoice: string, format: "wav" | "mp3"): Promise<QwenAudio> {
  const key = await getSecret("QWEN_API_KEY");
  const url = qwenEndpoint();
  if (!key || !url) throw new Error("Key Qwen atau Workspace ID Qwen belum diisi di Pusat Kendali serahin.");
  const model = setting("QWEN_TTS_MODEL") || QWEN_TTS_MODEL_DEFAULT;
  const v = qwenVoice(googleVoice, looksEnglish(text));
  const out: QwenAudio = { chunks: [], model, voice: v.voice, inputTokens: 0, outputTokens: 0, chars: 0 };
  for (const part of splitForTts(text)) {
    let res: Response | null = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      res = await fetch(url, {
        method: "POST",
        headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
        body: JSON.stringify({
          model,
          input: { text: part, voice: v.voice, format, sample_rate: 24000, enable_markdown_filter: true, ...(v.hints ? { language_hints: v.hints } : {}) },
        }),
        signal: AbortSignal.timeout(60_000),
      });
      if (res.status !== 429 && res.status < 500) break;
      await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
    }
    type Body = { code?: string; message?: string; output?: { audio?: { url?: string } };
      usage?: { input_tokens?: number; output_tokens?: number; total_tokens?: number; characters?: number } };
    const body = (await res!.json().catch(() => ({}))) as Body;
    if (body.code === "AllocationQuota.FreeTierOnly" || (res!.status === 403 && /free tier/i.test(body.message ?? ""))) {
      throw new QwenQuotaError(QWEN_QUOTA_MSG);
    }
    const audioUrl = body.output?.audio?.url;
    if (!res!.ok || !audioUrl) {
      throw new Error(`Suara Qwen ${res!.status}: ${String(body.code ?? "")} ${String(body.message ?? "tanpa audio").replaceAll(key, "***")}`.slice(0, 240));
    }
    const dl = await fetch(audioUrl, { signal: AbortSignal.timeout(60_000) });
    if (!dl.ok) throw new Error(`Unduh suara Qwen ${dl.status}`);
    out.chunks.push(Buffer.from(await dl.arrayBuffer()));
    out.inputTokens += Number(body.usage?.input_tokens ?? 0);
    out.outputTokens += Number(body.usage?.output_tokens ?? 0);
    out.chars += Number(body.usage?.characters ?? part.length);
  }
  return out;
}
