import Link from "next/link";
import type { WorkspaceCtx } from "@/lib/workspace/context";
import { ProduksiTabs } from "@/features/workspace/produksi-tabs";
import { approveOne, approveSelected, attachManualAsset, dropOne, rejectOne, rejectSelected, rerenderVisuals } from "@/app/t/[slug]/actions";
import { creditStatus, fmtCredits } from "@/lib/workforce/tenant-capabilities";
import { STUDIO_MODES } from "@/lib/workspace/features";
import type { TQcVerdict } from "@/lib/agents/contracts";
import { ContentPreview, Captions, DownloadLinks, FORMAT_LABEL, SceneList, StudioProgress, type Script } from "@/components/content-card";
import { AutoRefresh } from "@/components/office";
import { SceneRevise } from "./scene-revise";
import { AutoApprovePanel } from "./auto-approve";
import { MEDIA_COLS, byItem, resolveMedia, type MediaRow } from "@/lib/media/urls";

/** Alur produksi = tab: dibaca kiri ke kanan seperti papan kerja. */
const TABS = [
  { id: "racik", label: "Sedang diracik", statuses: ["idea", "pilih_angle", "scripting", "qc", "butuh_izin"] },
  { id: "pilih", label: "Tunggu keputusan", statuses: ["pending_approval"] },
  { id: "proses", label: "Diproduksi", statuses: ["approved", "producing"] },
  { id: "siap", label: "Siap tayang", statuses: ["ready", "scheduled", "published"] },
  { id: "gagal", label: "Perlu tindakan", statuses: ["failed"] },
];
const PREP: Record<string, string> = {
  idea: "Arif menyiapkan angle", pilih_angle: "Pilih angle", scripting: "Sekar menulis naskah", qc: "Tari mengecek", butuh_izin: "Perlu izin biaya",
};
const monthStart = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10); };

export async function StudioView({ ctx, searchParams }: { ctx: WorkspaceCtx; searchParams: { t?: string } }) {
  const { slug, base } = ctx;
  const { supabase, tenant, role } = ctx;
  const canAct = ["owner", "admin", "approver"].includes(role);
  const statuses = TABS.flatMap((x) => x.statuses);
  const [{ data: all }, credit, { data: cfg }, { count: aired }, { data: auto }, { data: autoRows }] = await Promise.all([
    supabase.from("content_items")
      .select("id, plan_date, format, platforms, pillar, hook, script, status, qc, qc_score, credit_estimate, source_mode, revision, publications(platform, scheduled_at, attribution_code)")
      .eq("tenant_id", tenant.id).in("status", statuses).order("plan_date", { ascending: false }).order("created_at").limit(160),
    creditStatus(supabase, tenant.id),
    supabase.from("tenant_config").select("video_cost_cap").eq("tenant_id", tenant.id).maybeSingle(),
    supabase.from("content_items").select("id", { count: "exact", head: true }).eq("tenant_id", tenant.id).eq("status", "published").gte("plan_date", monthStart()),
    // Kueri terpisah: bila kolom lolos otomatis belum ada, kartu lain tetap tampil.
    supabase.from("tenant_config").select("auto_approve_score").eq("tenant_id", tenant.id).maybeSingle(),
    supabase.from("approvals").select("content_item_id").eq("tenant_id", tenant.id).is("approver", null)
      .like("note", "Lolos otomatis%").gte("created_at", monthStart()).limit(500),
  ]);
  const autoIds = new Set((autoRows ?? []).map((r) => r.content_item_id as string));
  // Tahap racik hanya untuk video Studio; ide konten biasa tetap di Rencana.
  const items = (all ?? []).filter((i) => i.format === "video_scenes" || !TABS[0].statuses.includes(i.status));
  const countOf = (x: (typeof TABS)[number]) => items.filter((i) => x.statuses.includes(i.status)).length;
  // Tanpa pilihan tab: buka "Tunggu keputusan" bila ada yang menunggu, supaya tidak ada video yang tertahan.
  const tab = TABS.find((x) => x.id === searchParams.t) ?? (countOf(TABS[1]) ? TABS[1] : TABS[3]);
  const shown = items.filter((i) => tab.statuses.includes(i.status));
  const { data: rows } = shown.length
    ? await supabase.from("assets").select(MEDIA_COLS).eq("tenant_id", tenant.id).in("content_item_id", shown.map((i) => i.id))
    : { data: [] };
  const media = byItem(await resolveMedia(supabase, (rows ?? []) as MediaRow[]));
  const pending = items.filter((i) => i.status === "pending_approval");
  const pendingCredits = pending.reduce((n, i) => n + (i.format === "video_scenes" && i.source_mode !== "naskah" ? Number(i.credit_estimate ?? 0) : 0), 0);
  const cap = cfg?.video_cost_cap ?? 200;
  const kpis = [
    { label: "Kredit bulan ini", value: fmtCredits(credit.used), sub: credit.quota != null ? `dari ${fmtCredits(credit.quota)}` : "tanpa batas kuota" },
    { label: "Batas per video", value: fmtCredits(cap), sub: "di atas ini perlu izin" },
    { label: "Tunggu keputusan", value: String(pending.length), sub: pendingCredits ? `≈ ${fmtCredits(pendingCredits)} bila disetujui` : "konten", hot: pending.length > 0 },
    { label: "Tayang bulan ini", value: String(aired ?? 0), sub: "konten terposting" },
  ];

  // Selama ada konten yang sedang diproses di layar, muat ulang berkala supaya progresnya bergerak.
  const busy = shown.some((i) => ["approved", "producing", "idea", "scripting", "qc"].includes(i.status));

  return (
    <>
      {busy && <AutoRefresh every={15000} />}
      <ProduksiTabs ctx={ctx} current="produksi" />
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="eyebrow">Studio</div>
          <h1 className="text-2xl font-semibold">Hasil produksi</h1>
          <p className="mt-1 text-sm text-[var(--ink-3)]">Semua konten tim AI dari diracik sampai tayang. Putuskan yang menunggu, unduh yang siap, dan pantau biayanya di satu tempat.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={`${base}/produksi/buat`} className="btn">+ Racik video</Link>
        </div>
      </header>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Ringkasan">
        {kpis.map((k) => (
          <div key={k.label} className={`card !p-4 ${k.hot ? "border-[var(--brand)]" : ""}`}>
            <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--ink-3)]">{k.label}</div>
            <div className={`mt-1 text-xl font-semibold tabular-nums ${k.hot ? "text-[var(--brand)]" : ""}`}>{k.value}</div>
            <div className="text-xs text-[var(--ink-3)]">{k.sub}</div>
          </div>
        ))}
      </section>

      <AutoApprovePanel slug={slug} score={(auto as { auto_approve_score?: number | null } | null)?.auto_approve_score ?? null}
        canEdit={["owner", "admin"].includes(role)} autoCount={autoIds.size} />

      <div className="flex flex-wrap gap-2">
        {STUDIO_MODES.filter((m) => ["produk", "foto", "naskah"].includes(m.id)).map((m) => (
          <Link key={m.id} href={`${base}/produksi/buat?mode=${m.id}`} className="rounded-full border border-dashed border-[var(--brand-line)] px-3 py-1.5 text-xs text-[var(--ink-2)] hover:border-[var(--brand)] hover:text-[var(--brand)]">
            + {m.label}
          </Link>
        ))}
      </div>

      <nav className="flex flex-wrap items-center gap-1.5" aria-label="Alur produksi">
        {TABS.map((x, k) => {
          const n = countOf(x);
          const on = x.id === tab.id;
          return (
            <span key={x.id} className="flex items-center gap-1.5">
              {k > 0 && k < TABS.length - 1 && <span aria-hidden className="text-[var(--ink-3)]">→</span>}
              {k === TABS.length - 1 && <span aria-hidden className="mx-1 h-5 w-px bg-[var(--brand-line)]" />}
              <Link href={`?t=${x.id}`} scroll={false}
                className={`rounded-full border px-4 py-2 text-sm ${on ? "border-[var(--brand)] bg-[var(--brand)] text-white" : x.id === "gagal" && n ? "border-red-300 bg-red-50 text-red-800" : "border-[var(--brand-line)] bg-white text-[var(--ink-2)] hover:bg-[var(--brand-soft)]"}`}>
                {x.label} <span className={on ? "opacity-80" : "text-[var(--ink-3)]"}>{n}</span>
              </Link>
            </span>
          );
        })}
      </nav>

      {tab.id === "racik" && (
        <div className="grid gap-3 md:grid-cols-2">
          {shown.map((i) => (
            <Link key={i.id} href={`${base}/produksi/buat`} className="card flex flex-col gap-2 !p-4 hover:border-[var(--brand)]">
              <div className="flex flex-wrap gap-1.5 text-xs">
                <span className={`badge ${["pilih_angle", "butuh_izin"].includes(i.status) ? "!bg-amber-100 !text-amber-800" : ""}`}>{PREP[i.status] ?? i.status}</span>
                <span className="badge">{STUDIO_MODES.find((m) => m.id === i.source_mode)?.label ?? FORMAT_LABEL[i.format] ?? i.format}</span>
              </div>
              <p className="font-medium leading-snug">{i.hook ?? (i.status === "pilih_angle" ? "3 angle siap dipilih" : "Angle sedang disiapkan…")}</p>
              {["pilih_angle", "butuh_izin"].includes(i.status) && <span className="text-xs text-[var(--brand)]">Butuh tindakan Anda di Racik Video →</span>}
            </Link>
          ))}
        </div>
      )}

      {tab.id === "pilih" && shown.length > 0 && (
        <section className="space-y-3">
          {canAct && (
            <form id="pilih-massal" action={approveSelected.bind(null, slug)}
              className="card sticky top-2 z-10 flex flex-wrap items-center gap-3 !py-3 text-sm">
              <span>Yang lolos cek Tari sudah dicentang. Ubah centangnya bila perlu, lalu putuskan sekaligus.</span>
              <span className="ml-auto flex gap-2">
                <button className="btn">Setujui yang dicentang</button>
                <button formAction={rejectSelected.bind(null, slug)} className="btn-ghost">Tolak yang dicentang</button>
              </span>
            </form>
          )}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {shown.map((i) => {
              const s = i.script as Script | null;
              const qc = i.qc as TQcVerdict | null;
              const m = media.get(i.id) ?? [];
              const score = i.qc_score != null ? Math.round(Number(i.qc_score)) : null;
              return (
                <article key={i.id} className="card flex flex-col gap-3 has-[input[data-pick]:checked]:border-[var(--brand)]">
                  <div className="flex items-start justify-between gap-2">
                    {canAct ? (
                      <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
                        <input data-pick type="checkbox" form="pilih-massal" name="id" value={i.id} defaultChecked={!!qc?.pass} className="h-4 w-4" />
                        Pilih
                      </label>
                    ) : <span />}
                    <div className="flex flex-wrap justify-end gap-1.5 text-xs">
                      <span className="badge">{FORMAT_LABEL[i.format] ?? i.format}</span>
                      <span className={`badge ${qc?.pass ? "!bg-green-100 !text-green-800" : "!bg-amber-100 !text-amber-800"}`}>
                        {qc?.pass ? "Lolos cek" : "Perlu dicek"}{score != null ? ` · ${score}` : ""}
                      </span>
                      {Number(i.revision) > 0 && <span className="badge">Revisi {i.revision}</span>}
                    </div>
                  </div>
                  {i.format === "video_scenes" ? null : <ContentPreview format={i.format} script={s} media={m} />}
                  <h2 className="font-semibold leading-snug">{s?.hook ?? i.hook}</h2>
                  {i.format === "video_scenes" && (
                    <details>
                      <summary className="cursor-pointer text-sm font-medium text-[var(--ink-2)]">
                        Naskah {s?.scenes?.length ?? 0} scene{i.source_mode === "naskah" ? " · naskah saja" : i.credit_estimate != null ? ` · ≈ ${i.credit_estimate} kredit` : ""}
                      </summary>
                      <div className="mt-2"><SceneRevise slug={slug} id={i.id} script={s} canAct={canAct} /></div>
                    </details>
                  )}
                  {qc?.issues?.length ? (
                    <ul className="space-y-0.5 text-xs">
                      {qc.issues.slice(0, 3).map((x, k) => <li key={k} className={x.severity === "block" ? "text-red-700" : "text-amber-700"}>• {x.detail}</li>)}
                    </ul>
                  ) : null}
                  {canAct && (
                    <div className="mt-auto space-y-2 border-t border-[var(--brand-line)] pt-3">
                      <form action={rejectOne.bind(null, slug, i.id)} className="flex gap-2">
                        <input name="note" required placeholder="Catatan revisi seluruh video" className="input !mt-0 text-sm" />
                        <button className="btn-ghost whitespace-nowrap">Revisi</button>
                      </form>
                      <div className="flex gap-2">
                        <form action={approveOne.bind(null, slug, i.id)} className="flex-1"><button className="btn w-full">Setujui</button></form>
                        <form action={dropOne.bind(null, slug, i.id)}><button className="btn-danger">Tolak</button></form>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
          <p className="text-xs text-[var(--ink-3)]">Detail lengkap (caption per platform, kutipan sumber) ada di <Link className="text-[var(--brand)] underline" href={`${base}/approval`}>Persetujuan</Link>.</p>
        </section>
      )}

      {!["racik", "pilih"].includes(tab.id) && <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {shown.map((i) => {
          const s = i.script as Script | null;
          // Video Studio: tampilkan video hasil susun saja, bukan gambar dan suara per scene.
          const all = media.get(i.id) ?? [];
          const m = i.format === "video_scenes" ? all.filter((x) => x.kind === "video") : all;
          const pubs = ((i.publications ?? []) as { platform: string; scheduled_at: string | null }[])
            .filter((p) => p.scheduled_at).sort((a, b) => a.scheduled_at!.localeCompare(b.scheduled_at!));
          const manual = m.find((x) => x.provider === "manual" && x.status !== "ready");
          return (
            <article key={i.id} className="card flex flex-col gap-3">
              {i.format === "video_scenes" && !m.some((x) => x.status === "ready" && x.view) && i.status !== "ready"
                ? <StudioProgress script={s} media={all} status={i.status} />
                : <ContentPreview format={i.format} script={s} media={m} />}
              <div className="flex flex-wrap gap-1.5 text-xs">
                <span className="badge">{FORMAT_LABEL[i.format] ?? i.format}</span>
                {autoIds.has(i.id) && <span className="badge !bg-green-100 !text-green-800">Lolos otomatis</span>}
                {pubs[0] && <span className="badge">Tayang {new Date(pubs[0].scheduled_at!).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", weekday: "short", hour: "2-digit", minute: "2-digit" })}</span>}
              </div>
              <h2 className="font-semibold leading-snug">{s?.hook ?? i.hook}</h2>
              <DownloadLinks media={m} />
              {i.format === "video_scenes" && (
                <details>
                  <summary className="cursor-pointer text-sm font-medium text-[var(--ink-2)]">
                    Naskah per scene
                  </summary>
                  <div className="mt-2"><SceneList script={s} /></div>
                </details>
              )}
              {manual && canAct && (
                <form action={attachManualAsset.bind(null, slug, manual.id)} className="space-y-2 rounded-xl bg-[var(--ground)] p-3 text-sm">
                  <p className="text-[var(--ink-2)]"><b>Dibuat manual:</b> {s?.visual_brief}</p>
                  <div className="flex gap-2"><input name="url" required placeholder="Link file final (Drive/Canva)" className="input !mt-0" /><button className="btn">Siap</button></div>
                </form>
              )}
              {i.status === "failed" && canAct && ["image", "carousel", "story", "video_scenes"].includes(i.format) && (
                <form action={rerenderVisuals.bind(null, slug, i.id)}><button className="btn w-full">{i.format === "video_scenes" ? "Render ulang video" : "Buat ulang gambar"}</button></form>
              )}
              <details className="mt-auto">
                <summary className="cursor-pointer text-sm font-medium text-[var(--ink-2)]">Caption siap tempel</summary>
                <div className="mt-2"><Captions script={s} platforms={i.platforms as string[]} /></div>
              </details>
            </article>
          );
        })}
      </div>}
      {!shown.length && (
        <div className="card text-center text-sm text-[var(--ink-3)]">
          {tab.id === "siap" ? "Belum ada yang siap tayang. Setujui konten di tab Tunggu keputusan." : tab.id === "pilih" ? "Tidak ada yang menunggu keputusan Anda." : tab.id === "racik" ? <>Belum ada video yang diracik. <Link className="text-[var(--brand)] underline" href={`${base}/produksi/buat`}>Racik video</Link>.</> : "Tidak ada konten di sini."}
        </div>
      )}
    </>
  );
}
