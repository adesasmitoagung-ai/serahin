"use server";
import { requireAdmin } from "@/lib/admin/auth";
import { loadPlatformConfig } from "@/lib/secrets";
import { isVoice, synthesize } from "@/lib/media/tts";

type State = { ok: boolean; msg?: string; at?: number; audio?: string };

/** Uji dengar suara narator (super-admin saja). Biaya ±Rp1 per contoh; tidak dicatat ke tenant mana pun. */
export async function previewVoice(_prev: State, fd: FormData): Promise<State> {
  await requireAdmin();
  await loadPlatformConfig();
  const voice = String(fd.get("voice") ?? "");
  const text = String(fd.get("text") ?? "").trim().slice(0, 300);
  if (!isVoice(voice)) return { ok: false, msg: "Pilih suara.", at: Date.now() };
  if (!text) return { ok: false, msg: "Tulis kalimat contoh.", at: Date.now() };
  try {
    const r = await synthesize(text, voice);
    return { ok: true, msg: `${r.seconds.toFixed(1)} detik · ${r.model}`, at: Date.now(), audio: `data:audio/wav;base64,${r.wav.toString("base64")}` };
  } catch (e) {
    return { ok: false, msg: (e as Error).message, at: Date.now() };
  }
}
