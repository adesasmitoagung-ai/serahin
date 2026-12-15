import Link from "next/link";
import { requireTenant } from "@/lib/tenant";
import { Avatar } from "@/components/office";
import { CapabilityChips } from "@/components/capability-chips";
import { EMPLOYEES, TEAMS, suggestHires, type Employee } from "@/lib/workforce/catalog";
import { byUsefulness, capabilitiesFor, type TenantCapabilityFacts } from "@/lib/workforce/capability-state";
import { loadCapabilityFacts } from "@/lib/workforce/tenant-capabilities";

export default async function TimPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { supabase, tenant } = await requireTenant(slug);
  const facts = await loadCapabilityFacts(supabase, tenant.id);
  const base = `/t/${slug}`;
  const isHired = (e: Employee) => !facts.hired || facts.hired.has(e.id);
  const hired = EMPLOYEES.filter(isHired);
  const usable = hired.reduce((a, e) => a + capabilitiesFor(e.id, facts).filter((c) => c.state === "siap").length, 0);
  const suggest = facts.hired ? suggestHires([...facts.hired]) : [];

  return (
    <>
      <section>
        <span className="eyebrow">Tim & kemampuan</span>
        <h1 className="mt-2 text-3xl font-semibold leading-tight text-[var(--ink)]">Apa saja yang bisa dikerjakan tim AI Anda</h1>
        <p className="mt-2 max-w-2xl text-[var(--ink-2)]">
          {hired.length} karyawan aktif dengan {usable} kemampuan siap dipakai. Klik karyawan untuk melihat semua kemampuannya, hasil kerja 30 hari terakhir, dan apa yang perlu dilengkapi.
        </p>
      </section>

      {suggest.length > 0 && (
        <section className="card border-[var(--brand)]">
          <h2 className="font-semibold">Disarankan untuk melengkapi tim Anda</h2>
          <p className="text-sm text-[var(--ink-3)]">Karyawan ini menerima atau menyerahkan pekerjaan langsung ke tim yang sudah Anda rekrut.</p>
          <div className="mt-3 grid gap-3 md:grid-cols-3">{suggest.map((e) => <Card key={e.id} e={e} base={base} facts={facts} locked />)}</div>
        </section>
      )}

      {TEAMS.map((t) => {
        const list = EMPLOYEES.filter((e) => e.team === t.id).sort((a, b) => Number(isHired(b)) - Number(isHired(a)));
        return (
          <section key={t.id}>
            <h2 className="text-lg font-semibold">{t.name}</h2>
            <p className="mb-3 text-sm text-[var(--ink-3)]">{t.mission}</p>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {list.map((e) => <Card key={e.id} e={e} base={base} facts={facts} locked={!isHired(e)} />)}
            </div>
          </section>
        );
      })}
    </>
  );
}

function Card({ e, base, facts, locked }: { e: Employee; base: string; facts: TenantCapabilityFacts; locked: boolean }) {
  const caps = capabilitiesFor(e.id, facts).sort(byUsefulness);
  return (
    <Link href={`${base}/tim/${e.id}`}
      className={`grid grid-cols-[52px_minmax(0,1fr)] gap-3 rounded-2xl border border-[var(--brand-line)] bg-white p-4 transition hover:-translate-y-0.5 hover:shadow-md ${locked ? "opacity-80" : ""}`}>
      <Avatar color={e.color} />
      <span className="min-w-0">
        <span className="font-semibold text-[var(--ink)]">{e.name}</span>
        {locked && <span className="ml-1.5 rounded-full bg-neutral-100 px-1.5 py-0.5 text-[10px] font-medium text-neutral-500">{e.status === "soon" ? "Segera hadir" : "Belum direkrut"}</span>}
        <span className="block text-xs text-[var(--ink-3)]">{e.role}</span>
        <span className="mt-1 block text-[13px] leading-snug text-[var(--ink-2)]">{e.job}</span>
        <CapabilityChips caps={caps} max={4} />
      </span>
    </Link>
  );
}
