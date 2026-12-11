import { CalendarTabs } from "@/components/calendar-tabs";
import { requireTenant } from "@/lib/tenant";
import { planDay } from "../actions";

export default async function Rencana({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ d?: string }> }) {
  const { slug } = await params;
  const sp = await searchParams;
  const { supabase, tenant } = await requireTenant(slug);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
  const date = sp.d ?? today;
  const { data: items } = await supabase.from("content_items").select("id, format, platforms, pillar, hook, status, revision")
    .eq("tenant_id", tenant.id).eq("plan_date", date).order("created_at");
  return (
    <>
      <CalendarTabs slug={slug} active="rencana" />
      <div className="card flex flex-wrap items-end gap-3">
        <form className="flex items-end gap-2">
          <label className="label">Lihat tanggal<input type="date" name="d" defaultValue={date} className="input" /></label>
          <button className="btn-ghost">Tampilkan</button>
        </form>
        <form action={planDay.bind(null, slug)} className="flex items-end gap-2">
          <input type="hidden" name="date" value={date} />
          <button className="btn">Buat rencana {date}</button>
        </form>
        <p className="text-xs text-neutral-500">Strategist mengisi semua slot kuota harian dari sinyal riset, lalu naskah ditulis dan dicek QC otomatis.</p>
      </div>
      <section className="card">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-neutral-500"><tr><th>Format</th><th>Platform</th><th>Pilar</th><th>Hook</th><th>Status</th></tr></thead>
          <tbody>
            {(items ?? []).map((i) => (
              <tr key={i.id} className="border-t border-neutral-100 align-top">
                <td className="py-1.5">{i.format}</td><td>{(i.platforms as string[]).join(", ")}</td><td>{i.pillar}</td>
                <td className="max-w-md">{i.hook}</td>
                <td><span className="badge">{i.status}{i.revision ? ` · rev ${i.revision}` : ""}</span></td>
              </tr>
            ))}
            {!items?.length && <tr><td colSpan={5} className="py-6 text-center text-neutral-500">Belum ada rencana untuk tanggal ini.</td></tr>}
          </tbody>
        </table>
      </section>
    </>
  );
}
