import Link from "next/link";
import type { WorkspaceCtx } from "@/lib/workspace/context";
import { attachManualAsset, rerenderVisuals } from "@/app/t/[slug]/actions";
import { ContentPreview, Captions, DownloadLinks, FORMAT_LABEL, SceneList, StudioProgress, type Script } from "@/components/content-card";
import { AutoRefresh } from "@/components/office";
import { MEDIA_COLS, byItem, resolveMedia, type MediaRow } from "@/lib/media/urls";

const TABS = [
  { id: "", label: "Siap tayang", statuses: ["ready", "scheduled", "published"] },
  { id: "proses", label: "Sedang dibuat", statuses: ["approved", "producing"] },
  { id: "gagal", label: "Perlu tindakan", statuses: ["failed"] },
];

export async function StudioView({ ctx, searchParams }: { ctx: WorkspaceCtx; searchParams: { t?: string } }) {
  const { slug, base } = ctx;
  const { t = "" } = searchParams;
  const { supabase, tenant, role } = ctx;
  const canAct = ["owner", "admin", "approver"].includes(role);
  const tab = TABS.find((x) => x.id === t) ?? TABS[0];
  const statuses = TABS.flatMap((x) => x.statuses);
  const { data: all } = await supabase.from("content_items")
    .select("id, plan_date, format, platforms, pillar, hook, script, status, publications(platform, scheduled_at, attribution_code)")
    .eq("tenant_id", tenant.id).in("status", statuses).order("plan_date", { ascending: false }).order("created_at").limit(120);
  const items = all ?? [];
  const shown = items.filter((i) => tab.statuses.includes(i.status));
  const { data: rows } = shown.length
    ? await supabase.from("assets").select(MEDIA_COLS).eq("tenant_id", tenant.id).in("content_item_id", shown.map((i) => i.id))
    : { data: [] };
  const media = byItem(await resolveMedia(supabase, (rows ?? []) as MediaRow[]));

  // Selama ada video yang sedang diproduksi di layar, muat ulang berkala supaya progresnya bergerak.
  const busy = shown.some((i) => ["approved", "producing"].includes(i.status));

  return (
    <>
      {busy && <AutoRefresh every={15000} />}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="eyebrow">Hasil produksi</div>
          <h1 className="text-2xl font-semibold">Hasil produksi tim AI</h1>
          <p className="mt-1 text-sm text-[var(--ink-3)]">Gambar, slide, dan video yang sudah disetujui. Unduh file, salin caption, lalu tayangkan sesuai jadwal Nathan.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={`${base}/produksi/aset`} className="btn-ghost">Perpustakaan aset</Link>
          <Link href={`${base}/produksi/buat`} className="btn">+ Buat video</Link>
        </div>
      </header>
      <nav className="flex flex-wrap gap-2" aria-label="Status produksi">
        {TABS.map((x) => {
          const n = items.filter((i) => x.statuses.includes(i.status)).length;
          const on = x.id === tab.id;
          return (
            <Link key={x.id} href={x.id ? `?t=${x.id}` : "?"} scroll={false}
              className={`rounded-full border px-4 py-2 text-sm ${on ? "border-[var(--brand)] bg-[var(--brand)] text-white" : "border-[var(--brand-line)] bg-white text-[var(--ink-2)] hover:bg-[var(--brand-soft)]"}`}>
              {x.label} <span className={on ? "opacity-80" : "text-[var(--ink-3)]"}>{n}</span>
            </Link>
          );
        })}
      </nav>

      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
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
      </div>
      {!shown.length && (
        <div className="card text-center text-sm text-[var(--ink-3)]">
          {tab.id === "" ? <>Belum ada yang siap tayang. Setujui konten di <Link className="text-[var(--brand)] underline" href={`${base}/approval`}>Persetujuan</Link>.</> : "Tidak ada konten di sini."}
        </div>
      )}
    </>
  );
}
