import Link from "next/link";
import { requireTenant } from "@/lib/tenant";
import { attachManualAsset, rerenderVisuals, sampleVideo } from "../actions";
import { ContentPreview, Captions, DownloadLinks, FORMAT_LABEL, type Script } from "@/components/content-card";
import { MEDIA_COLS, byItem, resolveMedia, type MediaRow } from "@/lib/media/urls";

const TABS = [
  { id: "", label: "Siap tayang", statuses: ["ready", "scheduled", "published"] },
  { id: "proses", label: "Sedang dibuat", statuses: ["approved", "producing"] },
  { id: "gagal", label: "Perlu tindakan", statuses: ["failed"] },
];

export default async function Studio({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ t?: string }> }) {
  const [{ slug }, { t = "" }] = await Promise.all([params, searchParams]);
  const { supabase, tenant, role } = await requireTenant(slug);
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

  return (
    <>
      <header>
        <div className="eyebrow">Studio</div>
        <h1 className="text-2xl font-semibold">Hasil produksi tim AI</h1>
        <p className="mt-1 text-sm text-[var(--ink-3)]">Gambar, slide, dan video yang sudah disetujui. Unduh file, salin caption, lalu tayangkan sesuai jadwal Nathan.</p>
      </header>
      {(role === "owner" || role === "admin") && (
        <form action={sampleVideo.bind(null, slug)} className="card space-y-2 text-sm">
          <h2 className="font-semibold">Buat contoh video AI</h2>
          <input name="title" required maxLength={200} placeholder="Judul, misal: Teaser launch FIGHT FOR IT" className="input" />
          <textarea name="brief" required minLength={20} maxLength={2000} rows={3} className="input"
            placeholder="Gambarkan suasana, adegan, dan emosi yang diinginkan. Tidak perlu naskah buku." />
          <p className="text-xs text-[var(--ink-3)]">Satu klip 8 detik, 9:16, 720p lewat APIMart Veo 3.1 Lite, sekitar Rp5 ribu. Muncul di tab Sedang dibuat lalu Siap tayang. Tidak dipublikasikan otomatis.</p>
          <button className="btn">Buat contoh</button>
        </form>
      )}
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
          const m = media.get(i.id) ?? [];
          const pubs = ((i.publications ?? []) as { platform: string; scheduled_at: string | null }[])
            .filter((p) => p.scheduled_at).sort((a, b) => a.scheduled_at!.localeCompare(b.scheduled_at!));
          const manual = m.find((x) => x.provider === "manual" && x.status !== "ready");
          return (
            <article key={i.id} className="card flex flex-col gap-3">
              <ContentPreview format={i.format} script={s} media={m} />
              <div className="flex flex-wrap gap-1.5 text-xs">
                <span className="badge">{FORMAT_LABEL[i.format] ?? i.format}</span>
                {pubs[0] && <span className="badge">Tayang {new Date(pubs[0].scheduled_at!).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", weekday: "short", hour: "2-digit", minute: "2-digit" })}</span>}
              </div>
              <h2 className="font-semibold leading-snug">{s?.hook ?? i.hook}</h2>
              <DownloadLinks media={m} />
              {manual && canAct && (
                <form action={attachManualAsset.bind(null, slug, manual.id)} className="space-y-2 rounded-xl bg-[var(--ground)] p-3 text-sm">
                  <p className="text-[var(--ink-2)]"><b>Dibuat manual:</b> {s?.visual_brief}</p>
                  <div className="flex gap-2"><input name="url" required placeholder="Link file final (Drive/Canva)" className="input !mt-0" /><button className="btn">Siap</button></div>
                </form>
              )}
              {i.status === "failed" && canAct && ["image", "carousel", "story"].includes(i.format) && (
                <form action={rerenderVisuals.bind(null, slug, i.id)}><button className="btn w-full">Buat ulang gambar</button></form>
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
          {tab.id === "" ? <>Belum ada yang siap tayang. Setujui konten di <Link className="text-[var(--brand)] underline" href={`/t/${slug}/approval`}>Persetujuan</Link>.</> : "Tidak ada konten di sini."}
        </div>
      )}
    </>
  );
}
