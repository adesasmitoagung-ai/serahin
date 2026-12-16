import { CalendarTabs } from "@/components/calendar-tabs";
import type { WorkspaceCtx } from "@/lib/workspace/context";
import { appCredentials } from "@/lib/channels/instagram/api";
import { isPlatformAdmin } from "@/lib/admin/auth";
import { disconnectInstagram, markPublished, markScheduled, retryInstagram } from "@/app/t/[slug]/actions";

type Pub = {
  id: string; platform: string; scheduled_at: string | null; status: string; attribution_code: string; caption: string | null;
  publish_state: string | null; publish_error: string | null; permalink: string | null; content_items: { hook: string } | null;
};
type IgChannel = { id: string; username: string | null; handle: string; status: string; token_expires_at: string | null; last_error: string | null };

const dateId = (s: string) => new Date(s).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "medium", timeStyle: "short" });

const STATE: Record<string, { text: string; cls: string }> = {
  queued: { text: "Menunggu jadwal, tayang otomatis", cls: "!bg-sky-50 !text-sky-800" },
  container: { text: "Dikirim ke Instagram", cls: "!bg-sky-50 !text-sky-800" },
  published: { text: "Tayang di Instagram", cls: "!bg-emerald-50 !text-emerald-800" },
  error: { text: "Gagal diposting", cls: "!bg-red-50 !text-red-700" },
};

export async function JadwalView({ ctx, searchParams = {} }: { ctx: WorkspaceCtx; searchParams?: { ig?: string; igok?: string } }) {
  const { slug, base, supabase, tenant, role } = ctx;
  const isAdmin = ["owner", "admin"].includes(role);
  const canQueue = isAdmin || role === "approver";
  const [{ data: pubsRaw }, { data: chans }, app, platformAdmin] = await Promise.all([
    supabase.from("publications")
      .select("id, platform, scheduled_at, status, attribution_code, caption, publish_state, publish_error, permalink, content_items(hook)")
      .eq("tenant_id", tenant.id).order("scheduled_at", { ascending: true }).limit(200),
    supabase.from("channels").select("id, username, handle, status, token_expires_at, last_error")
      .eq("tenant_id", tenant.id).eq("platform", "instagram").eq("publish_via", "api").order("connected_at", { ascending: false }).limit(1),
    appCredentials().catch(() => null),
    isPlatformAdmin(supabase).catch(() => false),
  ]);
  const pubs = (pubsRaw ?? []) as unknown as Pub[];
  const ig = ((chans ?? []) as IgChannel[])[0];
  const igLive = ig?.status === "active";
  const drafts = pubs.filter((p) => p.status === "draft" || p.status === "exported").map((p) => p.id);
  const igDrafts = drafts.filter((id) => pubs.find((p) => p.id === id)?.platform === "instagram").length;
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <CalendarTabs base={base} active="jadwal" />
        <div className="flex gap-2">
          <a href={`/t/${slug}/export`} className="btn-ghost">Unduh jadwal (CSV)</a>
          {drafts.length > 0 && (
            <form action={markScheduled.bind(null, slug, drafts)}>
              <button className="btn">
                {igLive && canQueue && igDrafts > 0 ? `Jadwalkan ${drafts.length} posting (${igDrafts} Instagram tayang otomatis)` : `Tandai ${drafts.length} sudah dijadwalkan`}
              </button>
            </form>
          )}
        </div>
      </div>

      {searchParams.ig && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{searchParams.ig}</p>}
      {searchParams.igok && <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{searchParams.igok}</p>}

      {/* Kartu selalu tampil, juga sebelum integrasi siap, supaya terlihat apa yang sudah dibangun dan apa langkah berikutnya. */}
      <section className="card flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-semibold">Instagram tayang otomatis <span className="badge">beta</span></h2>
          {ig && ig.status !== "disconnected" ? (
            <p className="text-sm text-neutral-600">
              {igLive ? "Terhubung" : ig.status === "expired" ? "Izin habis, hubungkan ulang" : "Ada kendala"} sebagai <b>@{ig.username ?? ig.handle}</b>
              {igLive && ig.token_expires_at && <> · izin berlaku sampai {dateId(ig.token_expires_at)}, diperpanjang otomatis</>}
              {!igLive && ig.last_error && <> · {ig.last_error}</>}
            </p>
          ) : (
            <p className="text-sm text-neutral-600">Hubungkan akun Instagram Bisnis atau Kreator. Setelah itu, posting Instagram yang Anda jadwalkan dan sudah disetujui akan tayang sendiri pada jamnya. Setiap posting yang tayang memakai 2 kredit.</p>
          )}
          {!app && (
            <p className="mt-1 text-sm text-amber-800">
              Belum aktif: koneksi Instagram sedang disiapkan serahin.
              {platformAdmin && <> Isi App ID dan App Secret Instagram di <a href="/admin/integrasi" className="underline">Pusat Kendali → Integrasi</a> (langkahnya di docs/INSTAGRAM.md).</>}
            </p>
          )}
          {app && !isAdmin && !igLive && <p className="mt-1 text-sm text-neutral-500">Hanya owner atau admin workspace yang bisa menghubungkan akun.</p>}
        </div>
        <div className="flex gap-2">
          {(!ig || !igLive) && (app && isAdmin
            ? <a href={`/api/channels/instagram/connect?slug=${encodeURIComponent(slug)}`} className="btn">{ig && ig.status !== "disconnected" ? "Hubungkan ulang" : "Hubungkan Instagram"}</a>
            : <button className="btn" disabled aria-disabled="true" title={app ? "Hanya owner atau admin" : "Koneksi Instagram belum aktif"}>Hubungkan Instagram</button>)}
          {isAdmin && ig && ig.status !== "disconnected" && (
            <form action={disconnectInstagram.bind(null, slug, ig.id)}><button className="btn-ghost">Putuskan</button></form>
          )}
        </div>
      </section>

      <p className="text-sm text-neutral-600">
        Setiap posting membawa kode pelacak, jadi Anda tahu chat WhatsApp mana yang datang dari posting mana. Video AI Twin sudah membawa label AI di caption; aktifkan juga label &quot;AI-generated&quot; bawaan platform saat menjadwalkan.
        {igLive && " Posting Instagram yang dijadwalkan pemilik, admin, atau approver dikirim otomatis bila kontennya sudah disetujui."}
      </p>
      <section className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-neutral-500"><tr><th className="py-2">Waktu (WIB)</th><th>Platform</th><th>Kode pelacak</th><th>Konten</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {pubs.map((p) => {
              const st = p.platform === "instagram" && p.publish_state ? STATE[p.publish_state] : null;
              return (
                <tr key={p.id} className="border-t border-neutral-100 align-top">
                  <td className="py-1.5 whitespace-nowrap">{p.scheduled_at ? new Date(p.scheduled_at).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "short", timeStyle: "short" }) : "-"}</td>
                  <td>{p.platform}</td><td className="font-mono text-xs">{p.attribution_code}</td>
                  <td className="max-w-sm">{p.content_items?.hook}</td>
                  <td className="space-y-1">
                    <span className="badge">{p.status}</span>
                    {st && <span className={`badge ml-1 ${st.cls}`}>{st.text}</span>}
                    {p.publish_state === "error" && p.publish_error && <p className="max-w-xs text-xs text-red-700">{p.publish_error}</p>}
                    {p.permalink?.startsWith("https://www.instagram.com/") && <a href={p.permalink} target="_blank" rel="noreferrer" className="block text-xs underline">Lihat di Instagram</a>}
                  </td>
                  <td>
                    {p.publish_state === "error" && igLive && canQueue && (
                      <form action={retryInstagram.bind(null, slug, p.id)}><button className="btn-ghost">Coba lagi</button></form>
                    )}
                    {p.status !== "published" && !["queued", "container"].includes(p.publish_state ?? "") && (
                      <form action={markPublished.bind(null, slug, p.id)} className="flex gap-1">
                        <input name="external" placeholder="ID/link post" className="input mt-0 w-32" />
                        <button className="btn-ghost">Terbit</button>
                      </form>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </>
  );
}
