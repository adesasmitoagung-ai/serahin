import { CopyButton } from "@/components/copy-button";
import type { Media } from "@/lib/media/urls";
import { videoAspect } from "@/lib/media/prompts";

export const FORMAT_LABEL: Record<string, string> = {
  video_avatar: "Video AI Twin", video_ai: "Video AI", video_scenes: "Video per scene", video_quote: "Video kutipan",
  carousel: "Carousel", image: "Gambar feed", story: "Stories",
};

/** Status konten dalam bahasa klien (bukan kode database). */
export const STATUS_LABEL: Record<string, string> = {
  idea: "Ide", scripting: "Sedang ditulis", qc: "Sedang dicek", pilih_angle: "Menunggu Anda pilih sudut cerita",
  butuh_izin: "Butuh izin biaya", pending_approval: "Menunggu persetujuan Anda", approved: "Disetujui",
  producing: "Sedang diproduksi", ready: "Siap tayang", scheduled: "Terjadwal", published: "Sudah tayang",
  failed: "Gagal, bisa dibuat ulang", rejected: "Ditolak",
};
const PLATFORM: Record<string, string> = { tiktok: "TikTok", instagram: "Instagram", facebook: "Facebook", youtube: "YouTube" };

export type Script = {
  hook?: string; spoken_script?: string; on_screen_text?: string[]; slides?: string[]; visual_brief?: string;
  captions?: { tiktok?: string; instagram?: string; facebook?: string; youtube_title?: string; youtube_description?: string };
  hashtags?: string[]; cta?: string; quotes_used?: string[];
  /** Video AI: "16:9" untuk layar lebar; kosong = 9:16. */
  aspect?: string;
  scenes?: { seconds: number; visual: string; voiceover: string; on_screen_text?: string; sources?: string[] }[];
};

/** Naskah video per scene (Studio): detik, visual, suara narator, teks layar, dan jumlah sumber KB. */
export function SceneList({ script }: { script: Script | null }) {
  const scenes = script?.scenes ?? [];
  if (!scenes.length) return null;
  return (
    <ol className="space-y-2">
      {scenes.map((s, i) => (
        <li key={i} className="rounded-xl bg-[var(--ground)] p-3 text-sm">
          <div className="mb-1 flex flex-wrap items-center gap-2 text-xs text-[var(--ink-3)]">
            <b className="text-[var(--ink-2)]">Scene {i + 1}</b><span>{s.seconds} detik</span>
            <span>{s.sources?.length ? `${s.sources.length} fakta dari dokumen Anda` : "belum ada fakta dari dokumen"}</span>
          </div>
          <p className="text-xs text-[var(--ink-3)]">Visual: {s.visual}</p>
          <p className="mt-1">🎙 {s.voiceover}</p>
          {s.on_screen_text && <p className="mt-1 text-xs font-semibold">Teks layar: {s.on_screen_text}</p>}
        </li>
      ))}
    </ol>
  );
}

const isVisual = (f: string) => f === "image" || f === "carousel" || f === "story";

/** Visual preview of one content item: finished media when ready, otherwise a faithful mock from the script. */
export function ContentPreview({ format, script, media }: { format: string; script: Script | null; media: Media[] }) {
  const wide = format === "video_ai" && videoAspect(script) === "16:9";
  const ratio = wide ? "aspect-video" : format === "story" || format.startsWith("video") ? "aspect-[9/16]" : "aspect-[4/5]";
  const ready = media.filter((m) => m.status === "ready" && m.view);
  const rendering = media.some((m) => m.status === "rendering" || m.status === "queued");
  const video = ready.find((m) => m.kind === "video");

  if (video) {
    return <video src={video.view!} controls playsInline preload="metadata" className={`${ratio} w-full rounded-xl bg-black object-cover`} />;
  }
  // Video per scene yang belum disusun jadi MP4: tampilkan gambar scene pertama di layar 9:16 + deret scene lainnya.
  const scenesReady = format === "video_scenes" ? ready.filter((m) => m.kind === "image").sort((a, b) => a.position - b.position) : [];
  if (scenesReady.length) {
    return (
      <div className="space-y-1.5">
        <div className="relative aspect-[9/16] w-full overflow-hidden rounded-xl bg-black">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={scenesReady[0].view!} alt="Scene 1" loading="lazy" className="h-full w-full object-cover" />
          {script?.hook && <p className="absolute inset-x-2 bottom-2 rounded-lg bg-black/55 px-2 py-1.5 text-sm font-semibold leading-snug text-white">{script.hook}</p>}
        </div>
        {scenesReady.length > 1 && (
          <div className="grid grid-cols-4 gap-1">
            {scenesReady.slice(1, 5).map((m) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={m.id} src={m.view!} alt={`Scene ${m.position + 1}`} loading="lazy" className="aspect-[9/16] w-full rounded-md object-cover" />
            ))}
          </div>
        )}
      </div>
    );
  }
  if (isVisual(format) && ready.length) {
    return (
      <div className="flex snap-x snap-mandatory gap-2 overflow-x-auto pb-1">
        {ready.map((m) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={m.id} src={m.view!} alt={`Slide ${m.position + 1}`} loading="lazy"
            className={`${ratio} ${ready.length > 1 ? "w-[85%]" : "w-full"} shrink-0 snap-start rounded-xl border border-[var(--brand-line)] bg-[var(--ground-2)] object-cover`} />
        ))}
      </div>
    );
  }
  const lines = (format === "carousel" || format === "story" ? script?.slides : script?.on_screen_text) ?? [];
  return (
    <div className={`${ratio} relative flex w-full flex-col justify-between overflow-hidden rounded-xl bg-gradient-to-b from-[var(--brand)] to-[var(--brand-ink)] p-4 text-white`}>
      <div className="text-xs font-medium opacity-80">{FORMAT_LABEL[format] ?? format}</div>
      <div className="space-y-2">
        <p className="text-lg font-semibold leading-tight">{script?.hook}</p>
        {lines.slice(0, 3).map((l, i) => <p key={i} className="text-xs leading-snug opacity-90">{l}</p>)}
      </div>
      <div className="rounded-lg bg-black/25 px-3 py-2 text-xs leading-snug">
        {rendering ? <span className="dot-work">Dimas sedang membuat {format === "carousel" ? "slide" : "gambar"}…</span>
          : isVisual(format) ? (media.some((m) => m.status === "failed") ? "Gambar gagal dibuat. Coba buat ulang." : "Gambar dibuat setelah naskah lolos cek.")
          : "Pratinjau naskah. Video dibuat setelah disetujui."}
      </div>
    </div>
  );
}

/**
 * Progres produksi video Studio (mode hemat): suara dan gambar per scene, lalu penyusunan MP4.
 * Dipakai selama video belum siap; aset revisi lama sudah disaring oleh resolveMedia.
 */
export function StudioProgress({ script, media, status }: { script: Script | null; media: Media[]; status: string }) {
  const total = script?.scenes?.length ?? 0;
  const voice = media.filter((m) => m.kind === "audio" && m.status === "ready").length;
  const image = media.filter((m) => m.kind === "image" && m.status === "ready").length;
  const failed = media.some((m) => (m.kind === "image" || m.kind === "audio") && m.status === "failed");
  const composing = total > 0 && voice >= total && image >= total;
  const steps: [string, number, number][] = [["Suara narator", voice, total], ["Gambar scene", image, total]];
  return (
    <div className="aspect-[9/16] flex w-full flex-col justify-between rounded-xl bg-gradient-to-b from-[var(--brand)] to-[var(--brand-ink)] p-4 text-white">
      <div className="text-xs font-medium opacity-80">Video per scene · {total} scene</div>
      <div className="space-y-3">
        <p className="text-lg font-semibold leading-tight">{script?.hook}</p>
        {steps.map(([label, done, of]) => (
          <div key={label}>
            <div className="flex justify-between text-xs"><span>{label}</span><span className="tabular-nums">{done}/{of}</span></div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/25">
              <div className="h-full rounded-full bg-white" style={{ width: `${of ? Math.min(100, (done / of) * 100) : 0}%` }} />
            </div>
          </div>
        ))}
      </div>
      <div className="rounded-lg bg-black/25 px-3 py-2 text-xs leading-snug">
        {status === "failed" || failed ? "Sebagian scene gagal dibuat. Render ulang dari tab Perlu tindakan."
          : composing ? <span className="dot-work">Dimas sedang menyusun video…</span>
          : status === "approved" ? "Disetujui. Produksi dimulai sebentar lagi."
          : <span className="dot-work">Dimas sedang membuat suara dan gambar per scene…</span>}
      </div>
    </div>
  );
}

/** Captions ready to paste, one per platform, each with a copy button. */
export function Captions({ script, platforms }: { script: Script | null; platforms: string[] }) {
  const c = script?.captions ?? {};
  const tags = (script?.hashtags ?? []).map((h) => (h.startsWith("#") ? h : `#${h}`)).join(" ");
  const rows = platforms.map((p) => {
    const text = p === "youtube" ? [c.youtube_title, c.youtube_description].filter(Boolean).join("\n\n") : (c as Record<string, string | undefined>)[p] ?? c.instagram ?? "";
    return { p, text: [text, tags].filter(Boolean).join("\n\n") };
  });
  return (
    <div className="space-y-2">
      {rows.map(({ p, text }) => (
        <div key={p} className="rounded-xl bg-[var(--ground)] p-3">
          <div className="mb-1 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--ink-2)]">{PLATFORM[p] ?? p}</span>
            <CopyButton text={text} label="Salin caption" />
          </div>
          <p className="line-clamp-4 whitespace-pre-wrap text-sm text-[var(--ink-2)]">{text}</p>
        </div>
      ))}
    </div>
  );
}

export function DownloadLinks({ media }: { media: Media[] }) {
  const ready = media.filter((m) => m.status === "ready" && m.download);
  if (!ready.length) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {ready.map((m) => (
        <a key={m.id} href={m.download!} target="_blank" rel="noreferrer" className="btn-ghost !px-3 !py-1.5 text-xs">
          Unduh {m.kind === "video" ? "video" : ready.length > 1 ? `slide ${m.position + 1}` : "gambar"}
        </a>
      ))}
      {ready.some((m) => !m.storage_path && m.expires_at) && (
        <span className="self-center text-xs text-amber-700">Link berlaku sampai {new Date(ready.find((m) => m.expires_at)!.expires_at!).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "medium", timeStyle: "short" })}</span>
      )}
    </div>
  );
}
