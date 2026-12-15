import Link from "next/link";
import { notFound } from "next/navigation";
import { requireTenant } from "@/lib/tenant";
import { Avatar } from "@/components/office";
import { CapabilityList } from "@/components/capability-chips";
import { employee, teamOf, OFFERS } from "@/lib/workforce/catalog";
import { capabilitiesFor } from "@/lib/workforce/capability-state";
import { hireLink, loadCapabilityFacts } from "@/lib/workforce/tenant-capabilities";
import { jobSentence } from "@/lib/team";

const TZ = "Asia/Jakarta";
const fmtDay = (iso: string) => new Date(iso).toLocaleString("id-ID", { timeZone: TZ, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const n = (v: number) => v.toLocaleString("id-ID");
const daysAgoIso = (days: number) => new Date(Date.now() - days * 864e5).toISOString();

export default async function ProfilKaryawan({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const e = employee(id);
  if (!e) notFound();
  const { supabase, tenant, role } = await requireTenant(slug);
  const base = `/t/${slug}`;
  const T = tenant.id;
  const since = daysAgoIso(30);
  const agentIds = [e.id, ...(e.legacyId ? [e.legacyId] : [])];
  const isOps = ["owner", "admin"].includes(role);

  const [facts, jobs, outputs, runs] = await Promise.all([
    loadCapabilityFacts(supabase, T),
    e.jobs.length
      ? supabase.from("jobs").select("kind, status, created_at").eq("tenant_id", T).in("kind", e.jobs).gte("created_at", since).order("created_at", { ascending: false }).limit(500)
      : Promise.resolve({ data: [] as { kind: string; status: string; created_at: string }[] }),
    supabase.from("agent_outputs").select("title, kind, created_at").eq("tenant_id", T).in("agent", agentIds).order("created_at", { ascending: false }).limit(5),
    isOps
      ? supabase.from("agent_runs").select("cost_idr").eq("tenant_id", T).eq("employee_id", e.id).gte("created_at", since)
      : Promise.resolve({ data: [] as { cost_idr: number | null }[] }),
  ]);

  const caps = capabilitiesFor(e.id, facts);
  const hired = !facts.hired || facts.hired.has(e.id);
  const jobRows = jobs.data ?? [];
  const done = jobRows.filter((j) => j.status === "done").length;
  const failed = jobRows.filter((j) => j.status === "failed").length;
  const rate = done + failed ? Math.round((done / (done + failed)) * 100) : null;
  const lastActive = jobRows[0]?.created_at;
  const cost = (runs.data ?? []).reduce((a, r) => a + Number(r.cost_idr ?? 0), 0);
  const ready = caps.filter((c) => c.state === "siap").length;
  const offer = OFFERS.find((o) => o.public && o.unlocks[0] === e.id) ?? OFFERS.find((o) => o.unlocks.includes(e.id));
  const wa = hired ? null : hireLink(e.name, tenant.name);
  const people = (ids: string[]) => ids.map((x) => employee(x)).filter((x) => !!x);

  return (
    <>
      <Link href={`${base}/tim`} className="text-sm text-[var(--ink-3)] hover:text-[var(--brand)]">← Tim & kemampuan</Link>
      <section className="flex flex-col gap-4 md:flex-row md:items-center">
        <Avatar color={e.color} size={80} />
        <div className="min-w-0 flex-1">
          <span className="eyebrow">{e.team ? teamOf(e.team).name : "Pintu masuk"}</span>
          <h1 className="text-3xl font-semibold leading-tight text-[var(--ink)]">{e.name} <span className="text-lg font-normal text-[var(--ink-3)]">· {e.role}</span></h1>
          <p className="mt-1 max-w-2xl text-[var(--ink-2)]">{e.job}</p>
        </div>
        {!hired && (
          <div className="rounded-2xl border border-[var(--brand)] bg-[var(--brand-soft)] p-4 md:max-w-xs">
            <div className="font-semibold">{e.status === "soon" ? "Segera hadir" : `${e.name} belum direkrut`}</div>
            <p className="mt-1 text-sm text-[var(--ink-2)]">{e.status === "soon" ? "Daftar sekarang supaya Anda dihubungi saat karyawan ini siap." : `Termasuk dalam paket "${offer?.name ?? e.name}".`}</p>
            {wa ? <a href={wa} target="_blank" rel="noopener noreferrer" className="btn mt-3 w-full text-center">{e.status === "soon" ? "Masuk daftar tunggu" : `Rekrut ${e.name}`}</a>
              : <p className="mt-2 text-xs text-[var(--ink-3)]">Hubungi tim serahin untuk merekrut.</p>}
          </div>
        )}
      </section>

      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat v={`${ready}/${caps.length}`} l="kemampuan siap dipakai" />
        <Stat v={n(done)} l="tugas selesai (30 hari)" />
        <Stat v={rate === null ? "–" : `${rate}%`} l="tingkat berhasil" warn={rate !== null && rate < 80} />
        <Stat v={lastActive ? fmtDay(lastActive) : "–"} l="terakhir bekerja" />
        {isOps && <Stat v={`Rp${n(Math.round(cost))}`} l="biaya AI 30 hari (hanya pemilik/admin)" />}
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <section>
          <h2 className="mb-3 text-lg font-semibold">Kemampuan</h2>
          <CapabilityList caps={caps} base={base} />
        </section>
        <div className="space-y-6">
          <section className="card">
            <h2 className="font-semibold">Alur kerja</h2>
            <Flow label="Menerima pekerjaan dari" list={people(e.receivesFrom)} base={base} empty="Langsung dari Anda dan data bisnis Anda" />
            <Flow label="Menyerahkan hasil ke" list={people(e.handsTo)} base={base} empty="Langsung ke Anda" />
            {e.integrations.length > 0 && (
              <>
                <h3 className="mt-4 text-sm font-semibold">Integrasi</h3>
                <ul className="mt-1 flex flex-wrap gap-1.5">{e.integrations.map((i) => <li key={i} className="badge">{i}</li>)}</ul>
              </>
            )}
          </section>
          <section className="card">
            <h2 className="font-semibold">Aktivitas terbaru</h2>
            {jobRows.length === 0 && (outputs.data ?? []).length === 0 ? (
              <p className="mt-2 text-sm text-[var(--ink-3)]">Belum ada aktivitas dalam 30 hari terakhir.</p>
            ) : (
              <ul className="mt-2 grid gap-2 text-sm">
                {(outputs.data ?? []).map((o, i) => (
                  <li key={`o${i}`} className="flex justify-between gap-2"><span>📄 {o.title}</span><span className="shrink-0 text-xs text-[var(--ink-3)]">{fmtDay(o.created_at)}</span></li>
                ))}
                {jobRows.slice(0, 8).map((j, i) => {
                  const s = jobSentence(j.kind, j.status);
                  return s ? (
                    <li key={`j${i}`} className="flex justify-between gap-2">
                      <span className={j.status === "failed" ? "text-red-700" : ""}>{s}</span>
                      <span className="shrink-0 text-xs text-[var(--ink-3)]">{fmtDay(j.created_at)}</span>
                    </li>
                  ) : null;
                })}
              </ul>
            )}
          </section>
        </div>
      </div>
    </>
  );
}

function Stat({ v, l, warn = false }: { v: string; l: string; warn?: boolean }) {
  return <div className={`rounded-2xl border p-4 ${warn ? "border-red-200 bg-red-50" : "border-[var(--brand-line)] bg-white"}`}><b className="block text-2xl font-semibold">{v}</b><span className="text-xs text-[var(--ink-3)]">{l}</span></div>;
}

function Flow({ label, list, base, empty }: { label: string; list: { id: string; name: string; color: string }[]; base: string; empty: string }) {
  return (
    <div className="mt-3">
      <div className="text-xs text-[var(--ink-3)]">{label}</div>
      {list.length ? (
        <div className="mt-1 flex flex-wrap gap-1.5">
          {list.map((p) => (
            <Link key={p.id} href={`${base}/tim/${p.id}`} className="inline-flex items-center gap-1.5 rounded-full border border-[var(--brand-line)] bg-white py-0.5 pl-0.5 pr-2.5 text-xs hover:border-[var(--brand)]">
              <span className="grid h-5 w-5 place-items-center rounded-full text-[10px] font-semibold text-white" style={{ background: p.color }}>{p.name[0]}</span>{p.name}
            </Link>
          ))}
        </div>
      ) : <div className="mt-1 text-sm text-[var(--ink-2)]">{empty}</div>}
    </div>
  );
}
