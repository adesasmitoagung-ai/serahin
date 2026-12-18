import "server-only";
import { getSecret, setting } from "@/lib/secrets";
import { qwenSynthesize, qwenTtsConfigured, QwenQuotaError } from "@/lib/media/tts-qwen";

/**
 * Suara narator Studio dan pesan suara balasan lead. Tiga vendor, satu pilihan suara (Aoede, Kore, Charon, ...):
 * 1. Google Cloud Text-to-Speech, Chirp 3: HD (GOOGLE_TTS_API_KEY): vendor utama.
 * 2. Qwen-Audio-TTS, Alibaba Cloud (QWEN_API_KEY + QWEN_WORKSPACE_ID): suara wanita/pria dipetakan ke suara Qwen.
 * 3. Gemini API TTS dari Google AI Studio (GEMINI_API_KEY): cadangan terakhir. Bila kuota gratis Qwen habis, otomatis ke sini.
 * Satu key platform (Pusat Kendali), dipakai semua tenant; biaya dicatat per tenant di agent_runs.
 * Output selalu WAV PCM 16-bit supaya durasi tiap scene bisa dihitung pasti untuk sinkron gambar dan suara.
 */
const BASE = process.env.GOOGLE_TTS_BASE_URL ?? "https://texttospeech.googleapis.com";
const GEMINI_BASE = process.env.GEMINI_TTS_BASE_URL ?? "https://generativelanguage.googleapis.com";
export const GEMINI_TTS_MODEL_DEFAULT = "gemini-2.5-flash-preview-tts";
const RATE = 24_000;
/** USD per 1 juta karakter (Chirp 3: HD), untuk pencatatan biaya. */
export const TTS_USD_PER_MCHAR = Number(process.env.TTS_USD_PER_MCHAR ?? 30);

export const VOICES = [
  { id: "id-ID-Chirp3-HD-Aoede", label: "Aoede (wanita)" },
  { id: "id-ID-Chirp3-HD-Kore", label: "Kore (wanita)" },
  { id: "id-ID-Chirp3-HD-Leda", label: "Leda (wanita)" },
  { id: "id-ID-Chirp3-HD-Zephyr", label: "Zephyr (wanita)" },
  { id: "id-ID-Chirp3-HD-Charon", label: "Charon (pria)" },
  { id: "id-ID-Chirp3-HD-Fenrir", label: "Fenrir (pria)" },
  { id: "id-ID-Chirp3-HD-Orus", label: "Orus (pria)" },
  { id: "id-ID-Chirp3-HD-Puck", label: "Puck (pria)" },
] as const;
export const isVoice = (v: unknown): v is string => typeof v === "string" && /^id-ID-[A-Za-z0-9-]{3,60}$/.test(v);
/** Suara default platform (Pusat Kendali), lalu Aoede. Dibaca setelah loadPlatformConfig(). */
export const defaultVoice = () => { const v = setting("STUDIO_TTS_VOICE"); return isVoice(v) ? v : VOICES[0].id; };

export type TtsVendor = "google" | "qwen" | "gemini";
/** Vendor yang dipakai: Google Cloud bila key-nya ada, lalu Qwen, lalu Gemini, selain itu null. */
export async function ttsVendor(): Promise<TtsVendor | null> {
  if (await getSecret("GOOGLE_TTS_API_KEY")) return "google";
  if (await qwenTtsConfigured()) return "qwen";
  if (await getSecret("GEMINI_API_KEY")) return "gemini";
  return null;
}
export async function ttsConfigured() {
  return (await ttsVendor()) !== null;
}
export const TTS_MISSING = "Key suara belum diisi di Pusat Kendali serahin (Google Text-to-Speech, Qwen, atau Gemini).";

/** Nama suara pendek untuk Gemini: id-ID-Chirp3-HD-Aoede → Aoede. */
export const geminiVoice = (voice: string) => (isVoice(voice) ? voice : VOICES[0].id).split("-").pop()!;

/** Bungkus PCM 16-bit mono mentah (keluaran Gemini) menjadi WAV. */
export function pcmToWav(pcm: Buffer, rate = RATE): Buffer {
  const h = Buffer.alloc(44);
  h.write("RIFF", 0); h.writeUInt32LE(36 + pcm.length, 4); h.write("WAVE", 8); h.write("fmt ", 12);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write("data", 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

/** PCM mentah dan sample rate dari WAV 16-bit mono (untuk menyambung beberapa potongan suara). */
export function wavPcm(wav: Buffer): { pcm: Buffer; rate: number } {
  let off = 12, rate = RATE;
  while (off + 8 <= wav.length) {
    const id = wav.toString("ascii", off, off + 4);
    const size = wav.readUInt32LE(off + 4);
    if (id === "fmt ") rate = wav.readUInt32LE(off + 12);
    if (id === "data") return { pcm: wav.subarray(off + 8, Math.min(wav.length, off + 8 + size)), rate };
    off += 8 + size + (size % 2);
  }
  return { pcm: Buffer.alloc(0), rate };
}

/** Durasi audio WAV PCM 16-bit dari header (chunk "data"). */
export function wavSeconds(wav: Buffer): number {
  let off = 12;
  let rate = RATE, channels = 1, bits = 16;
  while (off + 8 <= wav.length) {
    const id = wav.toString("ascii", off, off + 4);
    const size = wav.readUInt32LE(off + 4);
    if (id === "fmt ") { channels = wav.readUInt16LE(off + 10); rate = wav.readUInt32LE(off + 12); bits = wav.readUInt16LE(off + 22); }
    if (id === "data") return Math.min(size, wav.length - off - 8) / (rate * channels * (bits / 8));
    off += 8 + size + (size % 2);
  }
  return 0;
}

/** inputTokens/outputTokens: vendor yang menagih per token (Qwen); selain itu jumlah karakter dan 0. */
export type Speech = { wav: Buffer; seconds: number; chars: number; usd: number; model: string; inputTokens: number; outputTokens: number };
export type VoiceNote = { audio: Buffer; mime: string; ext: "mp3" | "wav"; chars: number; usd: number; model: string; inputTokens: number; outputTokens: number };

/**
 * Pesan suara (mis. balasan lead): mp3 bila vendor mendukung (Google, Qwen), WAV dari Gemini.
 * Kuota gratis Qwen habis → pindah ke Gemini bila key-nya ada.
 */
export async function voiceNote(text: string, voice: string): Promise<VoiceNote> {
  const input = text.trim().slice(0, 1500);
  if (!input) throw new Error("teks suara kosong");
  const vendor = await ttsVendor();
  if (vendor === "qwen") {
    try {
      const q = await qwenSynthesize(input, voice, "mp3");
      return { audio: Buffer.concat(q.chunks), mime: "audio/mpeg", ext: "mp3", chars: q.chars, usd: 0,
        model: `qwen-tts:${q.model}:${q.voice}`, inputTokens: q.inputTokens, outputTokens: q.outputTokens };
    } catch (e) {
      if (!(e instanceof QwenQuotaError) || !(await getSecret("GEMINI_API_KEY"))) throw e;
    }
  }
  const s = vendor === "google" ? await synthesizeGoogle(input, voice, "MP3") : await synthesizeGemini(input, voice);
  return vendor === "google"
    ? { audio: s.wav, mime: "audio/mpeg", ext: "mp3", chars: s.chars, usd: s.usd, model: s.model, inputTokens: s.chars, outputTokens: 0 }
    : { audio: s.wav, mime: "audio/wav", ext: "wav", chars: s.chars, usd: s.usd, model: s.model, inputTokens: s.chars, outputTokens: 0 };
}

/** Suara narator Studio: selalu WAV supaya durasi tiap scene pasti. */
export async function synthesize(text: string, voice: string): Promise<Speech> {
  const input = text.trim().slice(0, 1500);
  if (!input) throw new Error("teks suara kosong");
  const vendor = await ttsVendor();
  if (vendor === "qwen") {
    try {
      const q = await qwenSynthesize(input, voice, "wav");
      const parts = q.chunks.map(wavPcm);
      const wav = pcmToWav(Buffer.concat(parts.map((p) => p.pcm)), parts[0]?.rate ?? RATE);
      return { wav, seconds: wavSeconds(wav), chars: q.chars, usd: 0, model: `qwen-tts:${q.model}:${q.voice}`,
        inputTokens: q.inputTokens, outputTokens: q.outputTokens };
    } catch (e) {
      if (!(e instanceof QwenQuotaError) || !(await getSecret("GEMINI_API_KEY"))) throw e;
      return synthesizeGemini(input, voice);
    }
  }
  if (vendor === "gemini") return synthesizeGemini(input, voice);
  return synthesizeGoogle(input, voice, "LINEAR16");
}

/** Google Cloud TTS. encoding MP3 mengembalikan mp3 di field `wav` (hanya dipakai voiceNote). */
async function synthesizeGoogle(input: string, voice: string, encoding: "LINEAR16" | "MP3"): Promise<Speech> {
  const key = await getSecret("GOOGLE_TTS_API_KEY");
  if (!key) throw new Error(TTS_MISSING);
  const res = await fetch(`${BASE}/v1/text:synthesize?key=${encodeURIComponent(key)}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      input: { text: input },
      voice: { languageCode: "id-ID", name: isVoice(voice) ? voice : VOICES[0].id },
      audioConfig: { audioEncoding: encoding, sampleRateHertz: RATE },
    }),
    signal: AbortSignal.timeout(60_000),
  });
  const body = (await res.json().catch(() => ({}))) as { audioContent?: string; error?: { message?: string } };
  if (!res.ok || !body.audioContent) {
    throw new Error(`Suara ${res.status}: ${String(body.error?.message ?? "tanpa audio").replaceAll(key, "***").slice(0, 200)}`);
  }
  const wav = Buffer.from(body.audioContent, "base64");
  const name = isVoice(voice) ? voice : VOICES[0].id;
  return { wav, seconds: encoding === "LINEAR16" ? wavSeconds(wav) : 0, chars: input.length, usd: (input.length / 1_000_000) * TTS_USD_PER_MCHAR,
    model: `google-tts:${name}`, inputTokens: input.length, outputTokens: 0 };
}

/** Gemini API (AI Studio): audio PCM 24 kHz mentah di candidates[0].content.parts[].inlineData. */
async function synthesizeGemini(input: string, voice: string): Promise<Speech> {
  const key = await getSecret("GEMINI_API_KEY");
  if (!key) throw new Error(TTS_MISSING);
  const model = setting("STUDIO_GEMINI_TTS_MODEL") || GEMINI_TTS_MODEL_DEFAULT;
  const name = geminiVoice(voice);
  const res = await fetch(`${GEMINI_BASE}/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      contents: [{ parts: [{ text: input }] }],
      generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: name } } } },
    }),
    signal: AbortSignal.timeout(90_000),
  });
  type Part = { inlineData?: { data?: string; mimeType?: string } };
  const body = (await res.json().catch(() => ({}))) as { candidates?: { content?: { parts?: Part[] } }[]; error?: { message?: string } };
  const part = body.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
  if (!res.ok || !part?.inlineData?.data) {
    const why = res.status === 429 ? "kuota harian Gemini habis, coba lagi besok atau isi key Google Text-to-Speech" : String(body.error?.message ?? "tanpa audio");
    throw new Error(`Suara Gemini ${res.status}: ${why.replaceAll(key, "***").slice(0, 200)}`);
  }
  const rate = Number(/rate=(\d+)/.exec(part.inlineData.mimeType ?? "")?.[1] ?? RATE);
  const wav = pcmToWav(Buffer.from(part.inlineData.data, "base64"), rate);
  return { wav, seconds: wavSeconds(wav), chars: input.length, usd: 0, model: `gemini-tts:${name}`, inputTokens: input.length, outputTokens: 0 };
}
