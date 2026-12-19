import Link from "next/link";
import type { WorkspaceCtx } from "@/lib/workspace/context";
import { approveAllPassing, approveOne, rejectOne, rerenderVisuals, setVideoAspect } from "@/app/t/[slug]/actions";
import { videoAspect } from "@/lib/media/prompts";
import { ContentPreview, Captions, FORMAT_LABEL, type Script } from "@/components/content-card";
import { SceneRevise } from "./scene-revise";
import { MEDIA_COLS, byItem, resolveMedia, type MediaRow } from "@/lib/media/urls";
import type { TQcVerdict } from "@/lib/agents/contracts";
import { creditStatus, fmtCredits } from "@/lib/workforce/tenant-capabilities";

const FILTERS = [
  { id: "", label: "Semua", match: () => true },
  { id: "video", label: "Video", match: (f: string) => f.startsWith("video") },
  { id: "visual", label: "Gambar & carousel", match: (f: string) => f === "image" || f === "carousel" },
  { id: "story", label: "Stories", match: (f: string) => f === "story" },
];

export async function PersetujuanView({ ctx, searchParams }: { ctx: WorkspaceCtx; searchParams: { f?: string } }) {
  const { slug, base } = ctx;
  const { f = "" } = searchParams;
  const { supabase, tenant, role } = ctx;
  const canDecide = ["owner", "admin", "approver"].includes(role);
  const { data: all } = await supabase.from("content_items").select("id, plan_date, format, platforms, pillar, hook, script, qc, revision, qc_score, credit_estimate, source_mode")
    .eq("tenant_id", tenant.id).eq("status", "pending_approval").order("plan_date").order("created_at");
  const items = all ?? [];
  const { data: rows } = items.length
    ? await supabase.from("assets").select(MEDIA_COLS).eq("tenant_id", tenant.id).in("content_item_id", items.map((i) => i.id))
    : { data: [] };
  const media = byItem(await resolveMedia(supabase, (rows ?? []) as MediaRow[]));
  const filter = FILTERS.find((x) => x.id === f) ?? FILTERS[0];
  const shown = items.filter((i) => filter.match(i.format));
  const passing = items.filter((i) => (i.qc as TQcVerdict | null)?.pass).length;
  // Transparansi biaya: estimasi kredit render video Studio yang menunggu, dibanding sisa jatah bulan ini.
  const credit = await creditStatus(supabase, tenant.id);
  const left = credit.quota != null ? Math.max(0, credit.quota - credit.used) : null;
  const est = (i: (typeof items)[number]) => (i.format === "video_scenes" && i.source_mode !== "naskah" ? Number(i.credit_estimate ?? 0) : 0);
  const pendingVideo = items.reduce((n, i) => n + est(i), 0);

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="eyebrow">Kotak persetujuan</div>
          <h1 className="page-title">{items.length ? `${items.length} konten menunggu keputusan Anda` : "Semua sudah diputuskan"}</h1>
          <p className="mt-1 text-sm text-[var(--ink-3)]">Sudah dicek Tari. Setujui untuk diproduksi dan dijadwalkan, atau tulis catatan supaya Sekar merevisi.</p>
        </div>
        {canDecide && passing > 0 && (
          <form action={approveAllPassing.bind(null, slug)}><button className="btn">Setujui {passing} yang lolos cek</button></form>
        )}
      </header>

      {(pendingVideo > 0 || credit.quota != null) && (
        <div className="card flex flex-wrap items-center gap-x-6 gap-y-1 !py-3 text-sm">
          <span>Kredit bulan ini: <b className="tabular-nums">{fmtCredits(credit.used)}</b>{credit.quota != null && <> dari <b className="tabular-nums">{fmtCredits(credit.quota)}</b></>}</span>
          {pendingVideo > 0 && <span>Video menunggu persetujuan: <b className="tabular-nums">≈ {fmtCredits(pendingVideo)}</b> bila semua disetujui</span>}
          {left != null && pendingVideo > left && <span className="text-amber-700">Melebihi sisa jatah ({fmtCredits(left)}). Pilih yang paling penting dulu atau minta tambah kuota.</span>}
        </div>
      )}

      <nav className="flex flex-wrap gap-2" aria-label="Saring format">
        {FILTERS.map((x) => {
          const n = items.filter((i) => x.match(i.format)).length;
          const on = x.id === filter.id;
          return (
            <Link key={x.id} href={x.id ? `?f=${x.id}` : "?"} scroll={false}
              className={`rounded-full border px-4 py-2 text-sm ${on ? "border-[var(--brand)] bg-[var(--brand)] text-white" : "border-[var(--brand-line)] bg-white text-[var(--ink-2)] hover:bg-[var(--brand-soft)]"}`}>
              {x.label} <span className={on ? "opacity-80" : "text-[var(--ink-3)]"}>{n}</span>
            </Link>
          );
        })}
      </nav>
      {!canDecide && <p className="text-sm text-[var(--ink-3)]">Peran Anda hanya bisa melihat. Keputusan diambil pemilik atau approver.</p>}

      <div className="grid gap-5 2xl:grid-cols-2">
        {shown.map((i) => {
          const s = i.script as Script | null;
          const qc = i.qc as TQcVerdict | null;
          const m = media.get(i.id) ?? [];
          const visual = ["image", "carousel", "story"].includes(i.format);
          return (
            <article key={i.id} className="card grid gap-5 md:grid-cols-[minmax(0,240px)_minmax(0,1fr)]">
              <div className="space-y-2">
                <ContentPreview format={i.format} script={s} media={m} />
                {i.format === "video_ai" && (canDecide ? (
                  <form action={setVideoAspect.bind(null, slug, i.id)} className="flex items-center gap-1.5">
                    <select name="aspect" defaultValue={videoAspect(s)} aria-label="Ukuran video" className="input !mt-0 !py-1.5 text-xs">
                      <option value="9:16">9:16 tegak (HP, Reels/TikTok)</option>
                      <option value="16:9">16:9 lebar (layar acara, YouTube)</option>
                    </select>
                    <button className="btn-ghost whitespace-nowrap !px-3 !py-1.5 text-xs">Simpan</button>
                  </form>
                ) : <p className="text-xs text-[var(--ink-3)]">Ukuran: {videoAspect(s)}</p>)}
                {visual && canDecide && m.some((x) => x.status !== "rendering") && (
                  <form action={rerenderVisuals.bind(null, slug, i.id)}><button className="btn-ghost w-full !py-1.5 text-xs">Buat ulang gambar</button></form>
                )}
              </div>
              <div className="min-w-0 space-y-3">
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="badge">{FORMAT_LABEL[i.format] ?? i.format}</span>
                  <span className="badge">{new Date(String(i.plan_date)).toLocaleDateString("id-ID", { weekday: "short", day: "numeric", month: "short" })}</span>
                  <span className="badge">{i.pillar}</span>
                  <span className={`badge ${qc?.pass ? "!bg-green-100 !text-green-800" : "!bg-amber-100 !text-amber-800"}`}>{qc?.pass ? "Lolos cek Tari" : "Perlu dicek"}</span>
                  {i.revision > 0 && <span className="badge">Revisi {i.revision}</span>}
                </div>
                <h2 className="text-lg font-semibold leading-snug">{s?.hook}</h2>
                {i.format === "video_scenes" ? (
                  <details open>
                    <summary className="cursor-pointer text-sm font-medium text-[var(--ink-2)]">
                      Naskah per scene{i.qc_score != null ? `, nilai cek Tari ${Math.round(Number(i.qc_score))}/100` : ""}{i.source_mode === "naskah" ? ", naskah saja" : i.credit_estimate != null ? `, ≈ ${i.credit_estimate} kredit untuk dibuat jadi video` : ""}
                    </summary>
                    <div className="mt-2"><SceneRevise slug={slug} id={i.id} script={s} canAct={canDecide} /></div>
                  </details>
                ) : i.format.startsWith("video") ? (
                  <details open className="group">
                    <summary className="cursor-pointer text-sm font-medium text-[var(--ink-2)]">Naskah yang diucapkan</summary>
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">{s?.spoken_script}</p>
                  </details>
                ) : (
                  <ol className="list-decimal space-y-1 pl-5 text-sm">{(s?.slides ?? []).map((x, k) => <li key={k}>{x}</li>)}</ol>
                )}
                <details>
                  <summary className="cursor-pointer text-sm font-medium text-[var(--ink-2)]">Caption per platform</summary>
                  <div className="mt-2"><Captions script={s} platforms={i.platforms as string[]} /></div>
                </details>
                {(qc?.issues?.length || s?.quotes_used?.length) ? (
                  <details>
                    <summary className="cursor-pointer text-sm font-medium text-[var(--ink-2)]">Catatan Tari & kutipan buku</summary>
                    <div className="mt-2 space-y-1 text-sm">
                      {qc?.issues?.map((x, k) => <p key={k} className={x.severity === "block" ? "text-red-700" : "text-amber-700"}>• {x.detail}</p>)}
                      {(s?.quotes_used ?? []).map((q, k) => <p key={k} className="text-[var(--ink-2)]">“{q}”</p>)}
                    </div>
                  </details>
                ) : null}
                {est(i) > 0 && (
                  <p className="text-xs text-[var(--ink-3)]">
                    Menyetujui video ini memakai <b className="text-[var(--ink-2)]">≈ {fmtCredits(est(i))}</b> ({s?.scenes?.length ?? 0} scene × gambar + suara)
                    {left != null && <>; sisa jatah setelahnya ≈ {fmtCredits(Math.max(0, left - est(i)))}</>}. Kredit dipotong hanya untuk scene yang berhasil dibuat.
                  </p>
                )}
                {canDecide && (
                  <div className="flex flex-wrap items-center gap-2 border-t border-[var(--brand-line)] pt-3">
                    <form action={approveOne.bind(null, slug, i.id)}><button className="btn">Setujui</button></form>
                    <form action={rejectOne.bind(null, slug, i.id)} className="flex min-w-[240px] flex-1 items-center gap-2">
                      <input name="note" required placeholder="Catatan revisi untuk Sekar" className="input !mt-0" />
                      <button className="btn-danger whitespace-nowrap">Revisi</button>
                    </form>
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>
      {!shown.length && (
        <div className="card text-center text-sm text-[var(--ink-3)]">
          {items.length ? "Tidak ada konten di format ini." : <>Belum ada yang menunggu. Buat rencana di <Link className="text-[var(--brand)] underline" href={`${base}/kanal`}>Kanal &amp; Publikasi → Kalender</Link>.</>}
        </div>
      )}
    </>
  );
}
