import "server-only";
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

/**
 * Penyusun video mode hemat: gambar per scene + suara narator per scene + teks layar (subtitle ASS)
 * menjadi satu MP4 vertikal 720x1280. Jalan hanya di fungsi worker yang membawa binary ffmpeg.
 */
export type ComposeScene = { image: Buffer; audio: Buffer; audioSeconds: number; text: string };

const W = 720, H = 1280;
const FONT_DIR = join(process.cwd(), "assets", "fonts");

export function ffmpegPath(): string | null {
  const fromEnv = process.env.FFMPEG_PATH;
  if (fromEnv && existsSync(fromEnv)) return fromEnv;
  // Path dirakit saat jalan (bukan require) supaya file tracer tidak menyalin binary ±80 MB ke
  // setiap halaman. Hanya /api/worker yang membawanya (outputFileTracingIncludes di next.config.ts).
  const pkg = ["ffmpeg", "static"].join("-");
  const p = join(process.cwd(), "node_modules", pkg, process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg");
  return existsSync(p) ? p : null;
}

/** Lama tampil tiap scene: durasi suara + jeda napas, minimal 1,5 detik. */
export const sceneSeconds = (audioSeconds: number) => Math.max(1.5, Math.round((audioSeconds + 0.35) * 100) / 100);

const ts = (s: number) => {
  const cs = Math.round(s * 100);
  const h = Math.floor(cs / 360000), m = Math.floor((cs % 360000) / 6000), sec = Math.floor((cs % 6000) / 100), c = cs % 100;
  return `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}.${String(c).padStart(2, "0")}`;
};
/** Teks aman untuk ASS: tanpa tag override, baris baru jadi \N. */
const assText = (t: string) => t.replace(/[{}\\]/g, "").replace(/\r?\n/g, "\\N").trim();

/** Subtitle ASS: teks layar per scene di bawah tengah, dan label AI di kiri atas bila tenant menyalakannya. */
export function buildAss(scenes: { seconds: number; text: string }[], aiLabel: boolean): string {
  const total = scenes.reduce((n, s) => n + s.seconds, 0);
  const lines: string[] = [];
  let t = 0;
  for (const s of scenes) {
    const text = assText(s.text);
    if (text) lines.push(`Dialogue: 0,${ts(t)},${ts(t + s.seconds)},Main,,0,0,0,,${text}`);
    t += s.seconds;
  }
  if (aiLabel) lines.push(`Dialogue: 1,${ts(0)},${ts(total)},Label,,0,0,0,,Dibuat dengan AI`);
  return [
    "[Script Info]", "ScriptType: v4.00+", `PlayResX: ${W}`, `PlayResY: ${H}`, "WrapStyle: 0", "ScaledBorderAndShadow: yes", "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    "Style: Main,Poppins,52,&H00FFFFFF,&H00FFFFFF,&H64000000,&H64000000,-1,0,0,0,100,100,0,0,3,16,0,2,70,70,260,1",
    "Style: Label,Poppins,26,&H00FFFFFF,&H00FFFFFF,&H78000000,&H78000000,-1,0,0,0,100,100,0,0,3,8,0,7,32,32,40,1",
    "",
    "[Events]", "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
    ...lines, "",
  ].join("\n");
}

/** Argumen ffmpeg (dipisah supaya bisa diuji tanpa menjalankan ffmpeg). */
export function ffmpegArgs(dir: string, durations: number[], fontDir = FONT_DIR, motion = false): string[] {
  const n = durations.length;
  const inputs = durations.flatMap((d, i) => ["-loop", "1", "-t", String(d), "-i", join(dir, `img${i}`)]);
  const audio = durations.flatMap((_, i) => ["-i", join(dir, `voice${i}.wav`)]);
  // motion: zoom pelan (Ken Burns) untuk foto asli, bergantian masuk/keluar supaya tidak monoton.
  const zoom = (i: number) => (i % 2 === 0 ? "min(1+0.0012*on,1.12)" : "max(1.12-0.0012*on,1)");
  const v = durations.map((d, i) => motion
    ? `[${i}:v]scale=${W * 2}:${H * 2}:force_original_aspect_ratio=increase,crop=${W * 2}:${H * 2},setsar=1,fps=30,` +
      `zoompan=z='${zoom(i)}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=${W}x${H}:fps=30,format=yuv420p,trim=duration=${d},setpts=PTS-STARTPTS[v${i}]`
    : `[${i}:v]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1,fps=30,format=yuv420p,trim=duration=${d},setpts=PTS-STARTPTS[v${i}]`);
  const a = durations.map((d, i) => `[${n + i}:a]aresample=48000,aformat=channel_layouts=mono,apad=whole_dur=${d}[a${i}]`);
  const graph = [
    ...v, ...a,
    `${durations.map((_, i) => `[v${i}]`).join("")}concat=n=${n}:v=1:a=0[vc]`,
    `[vc]ass=filename=${join(dir, "text.ass")}:fontsdir=${fontDir}[v]`,
    `${durations.map((_, i) => `[a${i}]`).join("")}concat=n=${n}:v=0:a=1[a]`,
  ].join(";");
  return [
    "-hide_banner", "-loglevel", "error", "-y", ...inputs, ...audio,
    "-filter_complex", graph, "-map", "[v]", "-map", "[a]",
    "-r", "30", "-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-c:a", "aac", "-b:a", "128k",
    "-movflags", "+faststart", "-shortest", join(dir, "out.mp4"),
  ];
}

export async function composeVideo(scenes: ComposeScene[], opts: { aiLabel: boolean; motion?: boolean }): Promise<{ mp4: Buffer; seconds: number }> {
  const bin = ffmpegPath();
  if (!bin) throw new Error("ffmpeg tidak tersedia di fungsi ini");
  if (!scenes.length) throw new Error("tidak ada scene");
  const dir = await mkdtemp(join(tmpdir(), "serahin-compose-"));
  try {
    const durations = scenes.map((s) => sceneSeconds(s.audioSeconds));
    await Promise.all(scenes.flatMap((s, i) => [writeFile(join(dir, `img${i}`), s.image), writeFile(join(dir, `voice${i}.wav`), s.audio)]));
    await writeFile(join(dir, "text.ass"), buildAss(scenes.map((s, i) => ({ seconds: durations[i], text: s.text })), opts.aiLabel));
    await new Promise<void>((resolve, reject) => {
      execFile(bin, ffmpegArgs(dir, durations, FONT_DIR, !!opts.motion), { timeout: 200_000, maxBuffer: 4 * 1024 * 1024 }, (err, _out, stderr) => {
        if (err) reject(new Error(`ffmpeg: ${String(stderr || err.message).slice(-400)}`));
        else resolve();
      });
    });
    return { mp4: await readFile(join(dir, "out.mp4")), seconds: durations.reduce((x, y) => x + y, 0) };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
