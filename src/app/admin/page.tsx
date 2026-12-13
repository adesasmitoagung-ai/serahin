import Link from "next/link";
import { requireAdmin, rupiah } from "@/lib/admin/auth";
import { keySource } from "@/lib/secrets";
import { ProviderTable, Section, Stat, TenantTable, type CostRow, type HealthRow, type KeyRow, type TenantRow } from "./parts";

const monthLabel = () => new Date().toLocaleDateString("id-ID", { timeZone: "Asia/Jakarta", month: "long", year: "numeric" });

type Alert = { tone: "warn" | "bad" | "ok"; title: string; body: string; href?: string };
const DOT = { warn: "bg-[#B45309]", bad: "bg-red-600", ok: "bg-[#0F766E]" };

export default async function Ringkasan() {
  const { supabase } = await requireAdmin();
  const [t, k, c, h] = await Promise.all([
    supabase.rpc("admin_tenants"), supabase.rpc("admin_provider_keys"),
    supabase.rpc("admin_provider_costs"), supabase.rpc("admin_health"),
  ]);
  const error = t.error ?? k.error ?? c.error ?? h.error;
  const tenants = (t.data ?? []) as TenantRow[];
  const keys = (k.data ?? []) as KeyRow[];
  const costs = (c.data ?? []) as CostRow[];
  const health = (h.data ?? []) as HealthRow[];

  const month = tenants.reduce((n, x) => n + Number(x.cost_idr_month), 0);
  const active = tenants.filter((x) => Number(x.runs_30d) > 0);

  const alerts: Alert[] = [];
  const empty = keys.filter((x) => keySource(x.name, x.configured) === "kosong");
  if (empty.length) alerts.push({ tone: "warn", title: `${empty.length} kunci provider belum diisi`, body: empty.map((x) => x.label).join(", "), href: "/admin/provider" });
  for (const x of keys.filter((x) => x.configured && x.last_test_ok === false))
    alerts.push({ tone: "bad", title: `Tes kunci gagal: ${x.label}`, body: x.last_error ?? "Ganti kuncinya di Provider & biaya AI.", href: "/admin/provider" });
  for (const x of health)
    alerts.push({
      tone: "bad", href: `/admin/tenant/${x.tenant_id}`,
      title: `${x.tenant_name}: ${[x.failed_7d ? `${x.failed_7d} kerja gagal (7 hari)` : "", x.stuck ? `${x.stuck} antrian tertahan` : ""].filter(Boolean).join(", ")}`,
      body: x.last_error ?? "Antrian belum diambil worker lebih dari 30 menit.",
    });
  const attention = alerts.length;
  if (!health.length) alerts.push({ tone: "ok", title: "Antrian kerja sehat", body: "Tidak ada kerja gagal dalam 7 hari dan tidak ada antrian tertahan." });

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[13px] text-[var(--ink-3)]">{monthLabel()} · semua tenant</p>
          <h1 className="mt-1 text-[34px] font-semibold leading-tight">Ringkasan bisnis</h1>
        </div>
        <Link href="/admin/tenant/baru" className="btn">+ Onboard tenant baru</Link>
      </header>
      {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error.message}</p>}

      <div className="grid gap-3.5 [grid-template-columns:repeat(auto-fit,minmax(190px,1fr))]">
        <Stat label="MRR (pendapatan berulang)" value="Menyusul" note="Dihitung setelah modul tagihan dan kredit (tahap 2)" />
        <Stat label="Tenant aktif" value={`${active.length}`} note={`${tenants.length} tenant terdaftar, aktif = ada kerja 30 hari`} />
        <Stat label="Biaya AI bulan ini" value={rupiah(month)} note="Teks, gambar, video, riset, dari log agent_runs" />
        <Stat label="Margin kotor" value="Menyusul" note="(pendapatan − biaya AI) ÷ pendapatan, tahap 2" />
        <Stat label="Perlu perhatian" value={`${attention}`} tone={attention ? "warn" : "ok"} note="Kunci kosong, tes gagal, antrian bermasalah" />
      </div>

      <Section title="Tenant" aside={<Link href="/admin/tenant" className="hover:underline">Lihat semua tenant</Link>}>
        <TenantTable rows={tenants} />
      </Section>

      <Section title="Kesehatan & peringatan">
        <div className="rounded-xl border border-[var(--brand-line)] bg-white px-5 py-1.5">
          {alerts.map((a, i) => {
            const inner = (
              <div className="flex items-start gap-3 py-3.5">
                <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${DOT[a.tone]}`} />
                <div><p className="text-sm font-semibold">{a.title}</p><p className="text-[13px] text-[var(--ink-3)]">{a.body}</p></div>
              </div>
            );
            return <div key={i} className="border-t border-[#EEF0EE] first:border-0">{a.href ? <Link href={a.href} className="block hover:opacity-80">{inner}</Link> : inner}</div>;
          })}
        </div>
      </Section>

      <Section title="Provider & biaya AI" aside={<Link href="/admin/provider" className="hover:underline">Kelola kunci</Link>}>
        <ProviderTable keys={keys} costs={costs} />
      </Section>
    </>
  );
}
