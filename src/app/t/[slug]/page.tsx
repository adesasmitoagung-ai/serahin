import Link from "next/link";
import { requireTenant } from "@/lib/tenant";
import { dailySlots } from "@/lib/agents/slots";
import { runWorkerNow } from "./actions";

const STATUSES = ["idea", "scripting", "qc", "pending_approval", "approved", "producing", "ready", "scheduled", "published", "failed"];

export default async function Dashboard({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { supabase, tenant } = await requireTenant(slug);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
  const monthStart = today.slice(0, 8) + "01";
  const [items, todayItems, cfg, runs, jobs, pubs] = await Promise.all([
    supabase.from("content_items").select("status").eq("tenant_id", tenant.id),
    supabase.from("content_items").select("format, status").eq("tenant_id", tenant.id).eq("plan_date", today),
    supabase.from("tenant_config").select("quotas").eq("tenant_id", tenant.id).single(),
    supabase.from("agent_runs").select("cost_idr, ok").eq("tenant_id", tenant.id).gte("created_at", monthStart),
    supabase.from("jobs").select("id, kind, status, last_error, created_at").eq("tenant_id", tenant.id).order("created_at", { ascending: false }).limit(12),
    supabase.from("publications").select("status").eq("tenant_id", tenant.id),
  ]);
  const count = (s: string) => (items.data ?? []).filter((i) => i.status === s).length;
  const target = dailySlots((cfg.data?.quotas ?? {}) as Record<string, unknown>).length;
  const cost = (runs.data ?? []).reduce((a, r) => a + Number(r.cost_idr ?? 0), 0);
  const published = (pubs.data ?? []).filter((p) => p.status === "published").length;
  const videosDone = (items.data ?? []).filter((i) => ["ready", "scheduled", "published"].includes(i.status)).length;

  return (
    <>
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Dashboard · {today}</h1>
        <form action={runWorkerNow.bind(null, slug)}><button className="btn-ghost">Jalankan antrian</button></form>
      </div>
      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Rencana hari ini" value={`${todayItems.data?.length ?? 0} / ${target}`} />
        <Stat label="Menunggu approval" value={count("pending_approval")} href={`/t/${slug}/approval`} />
        <Stat label="Biaya AI bulan ini" value={`Rp${Math.round(cost).toLocaleString("id-ID")}`} sub={videosDone ? `±Rp${Math.round(cost / videosDone).toLocaleString("id-ID")}/konten` : undefined} />
        <Stat label="Posting terbit" value={published} href={`/t/${slug}/jadwal`} />
      </section>
      <section className="card">
        <h2 className="h2">Pipeline</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {STATUSES.map((s) => <span key={s} className="badge">{s}: {count(s)}</span>)}
        </div>
      </section>
      <section className="card">
        <h2 className="h2">Antrian kerja terbaru</h2>
        <table className="mt-3 w-full text-sm">
          <tbody>
            {(jobs.data ?? []).map((j) => (
              <tr key={j.id} className="border-t border-neutral-100">
                <td className="py-1.5">{j.kind}</td>
                <td><span className={`badge ${j.status === "failed" ? "bg-red-100 text-red-700" : ""}`}>{j.status}</span></td>
                <td className="max-w-md truncate text-xs text-red-600">{j.last_error}</td>
                <td className="text-right text-xs text-neutral-500">{new Date(j.created_at).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}

function Stat({ label, value, sub, href }: { label: string; value: string | number; sub?: string; href?: string }) {
  const body = (
    <div className="card">
      <div className="text-xs text-neutral-500">{label}</div>
      <div className="mt-1 text-2xl font-semibold">{value}</div>
      {sub && <div className="text-xs text-neutral-500">{sub}</div>}
    </div>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}
