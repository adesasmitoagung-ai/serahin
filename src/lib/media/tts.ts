import "server-only";
import { getSecret, setting } from "@/lib/secrets";

/**
 * Suara narator Studio lewat Google Cloud Text-to-Speech (Chirp 3: HD, Bahasa Indonesia).
 * Satu key platform (Pusat Kendali), dipakai semua tenant; biaya dicatat per tenant di agent_runs.
 * Output LINEAR16 (WAV) supaya durasi tiap scene bisa dihitung pasti untuk sinkron gambar dan suara.
 */
const BASE = process.env.GOOGLE_TTS_BASE_URL ?? "https://texttospeech.googleapis.com";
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

export async function ttsConfigured() {
  return !!(await getSecret("GOOGLE_TTS_API_KEY"));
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

export async function synthesize(text: string, voice: string): Promise<{ wav: Buffer; seconds: number; chars: number; usd: number }> {
  const key = await getSecret("GOOGLE_TTS_API_KEY");
  if (!key) throw new Error("Key Google Text-to-Speech belum diisi di Pusat Kendali serahin.");
  const input = text.trim().slice(0, 1500);
  if (!input) throw new Error("teks suara kosong");
  const res = await fetch(`${BASE}/v1/text:synthesize?key=${encodeURIComponent(key)}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      input: { text: input },
      voice: { languageCode: "id-ID", name: isVoice(voice) ? voice : VOICES[0].id },
      audioConfig: { audioEncoding: "LINEAR16", sampleRateHertz: RATE },
    }),
    signal: AbortSignal.timeout(60_000),
  });
  const body = (await res.json().catch(() => ({}))) as { audioContent?: string; error?: { message?: string } };
  if (!res.ok || !body.audioContent) {
    throw new Error(`Suara ${res.status}: ${String(body.error?.message ?? "tanpa audio").replaceAll(key, "***").slice(0, 200)}`);
  }
  const wav = Buffer.from(body.audioContent, "base64");
  return { wav, seconds: wavSeconds(wav), chars: input.length, usd: (input.length / 1_000_000) * TTS_USD_PER_MCHAR };
}
