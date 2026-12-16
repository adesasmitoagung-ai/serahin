import { reviseScene } from "@/app/t/[slug]/studio-actions";
import type { Script } from "@/components/content-card";

/**
 * Naskah per scene dengan revisi per scene: catatan untuk satu scene dikirim ke Sekar,
 * hanya scene itu yang ditulis ulang, lalu Tari mengecek lagi. Dipakai di Ruang Video dan Persetujuan.
 */
export function SceneRevise({ slug, id, script, canAct }: { slug: string; id: string; script: Script | null; canAct: boolean }) {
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
          {canAct && (
            <details className="mt-2">
              <summary className="cursor-pointer text-xs font-medium text-[var(--brand)]">Revisi scene ini saja</summary>
              <form action={reviseScene.bind(null, slug, id, i)} className="mt-2 flex gap-2">
                <input name="note" required minLength={3} maxLength={500} className="input !mt-0 text-sm"
                  placeholder={`Apa yang diubah di scene ${i + 1}?`} />
                <button className="btn-ghost whitespace-nowrap">Kirim ke Sekar</button>
              </form>
            </details>
          )}
        </li>
      ))}
    </ol>
  );
}
