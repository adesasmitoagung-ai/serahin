import Link from "next/link";
import { Download } from "lucide-react";
import { KanalTabs } from "@/components/kanal-tabs";
import type { WorkspaceCtx } from "@/lib/workspace/context";
import { platformOf } from "@/lib/channels/platforms";
import { markPublished, markScheduled, retryInstagram } from "@/app/t/[slug]/actions";

type Pub = {
  id: string; platform: string; scheduled_at: string | null; status: string; attribution_code: string;
  publish_state: string | null; publish_error: string | null; permalink: string | null; content_items: { hook: string } | null;
};

const STATUS: Record<string, { text: string; cls: string }> = {
  draft: { text: "Siap dijadwalkan", cls: "chip" },
  exported: { text: "Sudah diekspor", cls: "chip" },
  scheduled: { text: "Terjadwal", cls: "badge !bg-sky-50 !text-sky-800" },
  published: { text: "Tayang", cls: "badge !bg-emerald-50 !text-emerald-800" },
  failed: { text: "Gagal", cls: "badge !bg-red-50 !text-red-700" },
};
const IG_STATE: Record<string, string> = { queued: "Tayang otomatis pada jamnya", container: "Sedang dikirim ke Instagram", published: "Tayang di Instagram", error: "Gagal diposting otomatis" };
const FILTERS: [string, string][] = [["", "Semua"], ["siap", "Siap"], ["scheduled", "Terjadwal"], ["published", "Tayang"], ["failed", "Gagal"]];
const when = (s: string | null) => s ? new Date(s).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "Belum ada jam";

/**
 * Antrean tayang semua platform (dulu halaman Jadwal tayang). Instagram yang tersambung tayang otomatis; platform
 * lain lewat ekspor CSV ke aplikasi penjadwal lalu ditandai "Terbit".
 */
export async function AntreanView({ ctx, searchParams = {} }: { ctx: WorkspaceCtx; searchParams?: { s?: string; p?: string } }) {
  const { slug, base, supabase, tenant, role } = ctx;
  const canQueue = ["owner", "admin", "approver"].includes(role);
  const [{ data: pubsRaw }, { count: igLive }] = await Promise.all([
    supabase.from("publications")
      .select("id, platform, scheduled_at, status, attribution_code, publish_state, publish_error, permalink, content_items(hook)")
      .eq("tenant_id", tenant.id).order("scheduled_at", { ascending: true }).limit(300),
    supabase.from("channels").select("id", { count: "exact", head: true })
      .eq("tenant_id", tenant.id).eq("platform", "instagram").eq("publish_via", "api").eq("status", "active"),
  ]);
  const all = (pubsRaw ?? []) as unknown as Pub[];
  const live = (igLive ?? 0) > 0;
  const drafts = all.filter((p) => p.status === "draft" || p.status === "exported").map((p) => p.id);
  const igDrafts = drafts.filter((id) => all.find((p) => p.id === id)?.platform === "instagram").length;
  const s = searchParams.s ?? "";
  const pf = searchParams.p ?? "";
  const pubs = all.filter((p) => (!pf || p.platform === pf) && (!s || (s === "siap" ? ["draft", "exported"].includes(p.status) : p.status === s)));
  const platforms = [...new Set(all.map((p) => p.platform))];
  const q = (o: { s?: string; p?: string }) => {
    const u = new URLSearchParams(Object.entries({ s, p: pf, ...o }).filter(([, v]) => v) as [string, string][]).toString();
    return `${base}/kanal/antrean${u ? `?${u}` : ""}`;
  };
  const count = (k: string) => k === "" ? all.length : k === "siap" ? drafts.length : all.filter((p) => p.status === k).length;
  return (
    <>
      <KanalTabs base={base} active="antrean" />
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">Antrean tayang</h1>
          <p className="page-lead">Setiap posting membawa kode pelacak, jadi chat WhatsApp yang masuk bisa ditelusuri ke posting asalnya.{live ? " Posting Instagram yang sudah disetujui tayang sendiri pada jamnya." : ""}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={`/t/${slug}/export`} className="btn-ghost"><Download aria-hidden className="h-4 w-4" />Unduh CSV</a>
          {drafts.length > 0 && (
            <form action={markScheduled.bind(null, slug, drafts)}>
              <button className="btn">
                {live && canQueue && igDrafts > 0 ? `Jadwalkan ${drafts.length} posting (${igDrafts} Instagram otomatis)` : `Tandai ${drafts.length} sudah dijadwalkan`}
              </button>
            </form>
          )}
        </div>
      </header>
      <div className="flex flex-wrap items-center gap-2">
        {FILTERS.map(([k, label]) => (
          <Link key={k} href={q({ s: k })} aria-current={s === k ? "page" : undefined}
            className={`rounded-full border px-3 py-1 text-sm ${s === k ? "border-[var(--brand)] bg-[var(--brand)] text-white" : "border-[var(--brand-line)] bg-white hover:bg-[var(--brand-soft)]"}`}>
            {label} <span className="tabular-nums opacity-75">{count(k)}</span>
          </Link>
        ))}
        {platforms.length > 1 && (
          <span className="flex flex-wrap gap-1.5 md:ml-auto">
            {["", ...platforms].map((p) => (
              <Link key={p || "all"} href={q({ p })} aria-current={pf === p ? "page" : undefined}
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs ${pf === p ? "bg-[var(--ink)] text-white" : "bg-[var(--ground-2)] text-[var(--ink-2)] hover:bg-[var(--brand-soft)]"}`}>
                {p && <span className="h-2 w-2 rounded-full" style={{ background: platformOf(p)?.color }} />}{p ? platformOf(p)?.label ?? p : "Semua platform"}
              </Link>
            ))}
          </span>
        )}
      </div>
      {!pubs.length ? (
        <div className="card text-center text-sm text-[var(--ink-3)]">
          {all.length ? "Tidak ada posting dengan filter ini." : <>Antrean masih kosong. Konten yang Anda setujui di <Link href={`${base}/approval`} className="font-semibold text-[var(--brand)] underline">Persetujuan</Link> masuk ke sini lengkap dengan caption, jam tayang, dan kode pelacak.</>}
        </div>
      ) : (
        <ul className="card divide-y divide-[var(--brand-line)] !p-0">
          {pubs.map((p) => {
            const pl = platformOf(p.platform);
            const st = STATUS[p.status] ?? { text: p.status, cls: "chip" };
            const ig = p.platform === "instagram" && p.publish_state ? IG_STATE[p.publish_state] : null;
            return (
              <li key={p.id} className="flex flex-wrap items-start gap-x-4 gap-y-2 px-4 py-3 md:flex-nowrap md:items-center">
                <div className="w-full shrink-0 text-xs text-[var(--ink-3)] md:w-40">
                  <span className="flex items-center gap-1.5 font-semibold text-[var(--ink-2)]"><span className="h-2 w-2 rounded-full" style={{ background: pl?.color ?? "#999" }} />{pl?.label ?? p.platform}</span>
                  <span className="tabular-nums">{when(p.scheduled_at)} WIB</span>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-sm font-semibold leading-snug text-[var(--ink)]">{p.content_items?.hook ?? "Konten tanpa hook"}</p>
                  <p className="mt-0.5 font-mono text-xs text-[var(--ink-3)]">{p.attribution_code}</p>
                  {p.publish_state === "error" && p.publish_error && <p className="mt-1 text-xs text-red-700">{p.publish_error}</p>}
                </div>
                <div className="flex flex-wrap items-center gap-2 md:justify-end">
                  <span className={st.cls}>{st.text}</span>
                  {ig && <span className="text-xs text-[var(--ink-3)]">{ig}</span>}
                  {p.permalink?.startsWith("https://www.instagram.com/") && <a href={p.permalink} target="_blank" rel="noreferrer" className="text-xs font-semibold text-[var(--brand)] underline">Lihat posting</a>}
                  {p.publish_state === "error" && live && canQueue && (
                    <form action={retryInstagram.bind(null, slug, p.id)}><button className="btn-ghost !py-1.5">Coba lagi</button></form>
                  )}
                  {p.status !== "published" && !["queued", "container"].includes(p.publish_state ?? "") && (
                    <form action={markPublished.bind(null, slug, p.id)} className="flex gap-1">
                      <input name="external" placeholder="Link posting" aria-label="Link atau ID posting" className="input mt-0 w-32 !py-1.5" />
                      <button className="btn-ghost !py-1.5">Terbit</button>
                    </form>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <p className="text-xs text-[var(--ink-3)]">Video AI Twin sudah membawa label AI di caption; nyalakan juga label &quot;AI-generated&quot; bawaan platform saat menjadwalkan manual.</p>
    </>
  );
}
