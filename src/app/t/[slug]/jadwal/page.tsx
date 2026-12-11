import { CalendarTabs } from "@/components/calendar-tabs";
import { requireTenant } from "@/lib/tenant";
import { markPublished, markScheduled } from "../actions";

export default async function Jadwal({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { supabase, tenant } = await requireTenant(slug);
  const { data: pubs } = await supabase.from("publications")
    .select("id, platform, scheduled_at, status, attribution_code, caption, content_items(hook)")
    .eq("tenant_id", tenant.id).order("scheduled_at", { ascending: true }).limit(200);
  const drafts = (pubs ?? []).filter((p) => p.status === "draft" || p.status === "exported").map((p) => p.id);
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <CalendarTabs slug={slug} active="jadwal" />
        <div className="flex gap-2">
          <a href={`/t/${slug}/export`} className="btn-ghost">Export CSV untuk scheduler</a>
          {drafts.length > 0 && <form action={markScheduled.bind(null, slug, drafts)}><button className="btn">Tandai {drafts.length} sudah dijadwalkan</button></form>}
        </div>
      </div>
      <p className="text-sm text-neutral-600">Setiap posting punya kode atribusi (UTM + pesan pembuka WA). Video AI Twin sudah membawa label AI di caption; aktifkan juga label &quot;AI-generated&quot; bawaan platform saat menjadwalkan.</p>
      <section className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-neutral-500"><tr><th>Waktu (WIB)</th><th>Platform</th><th>Kode</th><th>Konten</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {(pubs ?? []).map((p) => (
              <tr key={p.id} className="border-t border-neutral-100 align-top">
                <td className="py-1.5 whitespace-nowrap">{p.scheduled_at ? new Date(p.scheduled_at).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "short", timeStyle: "short" }) : "-"}</td>
                <td>{p.platform}</td><td className="font-mono text-xs">{p.attribution_code}</td>
                <td className="max-w-sm">{(p.content_items as unknown as { hook: string } | null)?.hook}</td>
                <td><span className="badge">{p.status}</span></td>
                <td>
                  {p.status !== "published" && (
                    <form action={markPublished.bind(null, slug, p.id)} className="flex gap-1">
                      <input name="external" placeholder="ID/link post" className="input mt-0 w-32" />
                      <button className="btn-ghost">Terbit</button>
                    </form>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}
