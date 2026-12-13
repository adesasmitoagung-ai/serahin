import Link from "next/link";
import { notFound } from "next/navigation";
import { credits, requireAdmin, rupiah, when } from "@/lib/admin/auth";
import { agents, type TenantContext } from "@/lib/agents/registry";
import { EMPLOYEES, TEAMS, employee } from "@/lib/workforce/catalog";
import { restoreEmployeeVersion } from "../../console-actions";
import { Avatar } from "../../nav";
import { ErrorNote, Pill, Stat, tableWrap, td, th, type EmployeeUsage, type TenantRow } from "../../parts";
import { RequestForm } from "../../permintaan/request-form";
import { LiveEditor } from "./live-editor";

type Version = { id: string; tenant_id: string | null; version: number; instructions: string; model_route: string | null; note: string | null; restored_from: number | null; created_at: string };
type Run = { created_at: string; tenant_id: string; tenant_name: string; agent: string; model: string | null; ok: boolean; cost_idr: number; credits: number; duration_ms: number | null; error: string | null };
type Hire = { tenant_id: string; tenant_name: string; slug: string; status: string; source: string | null; starts_at: string | null };
type Setting = { name: string; value: string | null };

const STATUS = { live: { t: "Bekerja", tone: "teal" }, beta: { t: "Beta", tone: "blue" }, soon: { t: "Segera hadir", tone: "gray" } } as const;
const SAMPLE: TenantContext = { name: "Nama Tenant", voice: { tone: "(dari pengaturan suara tenant)", audience: "(audiens tenant)" }, offer: {} };
const REGISTRY = agents as unknown as Record<string, { tier: "writer" | "fast"; system: (t: TenantContext) => string }>;

export default async function KaryawanDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ scope?: string }> }) {
  const { id } = await params;
  const emp = employee(id);
  if (!emp || emp.id !== id) notFound();
  const { scope: scopeParam } = await searchParams;
  const { supabase } = await requireAdmin();

  const [tenantsQ, hiresQ, runsQ, versionsQ, usageQ, settingsQ, reqQ] = await Promise.all([
    supabase.rpc("admin_tenants"),
    supabase.rpc("admin_employee_hires", { p_employee: id }),
    supabase.rpc("admin_employee_runs", { p_employee: id, p_limit: 20 }),
    supabase.from("employee_versions").select("id, tenant_id, version, instructions, model_route, note, restored_from, created_at").eq("employee_id", id).order("version", { ascending: false }).limit(60),
    supabase.rpc("admin_employee_usage"),
    supabase.rpc("admin_platform_settings"),
    supabase.from("change_requests").select("id, title, status, created_at").ilike("area", `Karyawan AI · ${emp.name}%`).order("created_at", { ascending: false }).limit(4),
  ]);
  const tenants = (tenantsQ.data ?? []) as TenantRow[];
  const hires = (hiresQ.data ?? []) as Hire[];
  const runs = (runsQ.data ?? []) as Run[];
  const allVersions = (versionsQ.data ?? []) as Version[];
  const usage = ((usageQ.data ?? []) as EmployeeUsage[]).find((u) => u.employee_id === id);
  const settings = (settingsQ.data ?? []) as Setting[];

  const scope = tenants.find((t) => t.id === scopeParam) ?? null;
  const versions = allVersions.filter((v) => (v.tenant_id ?? null) === (scope?.id ?? null));
  const active = versions[0];
  const globalActive = allVersions.find((v) => v.tenant_id === null);

  const tier = REGISTRY[emp.agents[0]]?.tier ?? "writer";
  const set = (n: string) => settings.find((s) => s.name === n)?.value ?? process.env[n] ?? null;
  const defaultRoute = tier === "writer" ? set("AI_ROUTE_WRITER") ?? "apimart:claude-sonnet-5-5" : set("AI_ROUTE_FAST") ?? "apimart:gemini-3.8-flash";
  const fallbacks = (set("AI_FALLBACK_ROUTES") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const suggestions = [...new Set([set("AI_ROUTE_WRITER") ?? "apimart:claude-sonnet-5-5", set("AI_ROUTE_FAST") ?? "apimart:gemini-3.8-flash", ...fallbacks])];
  const team = TEAMS.find((t) => t.id === emp.team);
  const st = STATUS[emp.status];
  const people = (ids: string[]) => ids.map((x) => EMPLOYEES.find((e) => e.id === x)).filter((e): e is (typeof EMPLOYEES)[number] => !!e);
  const hiredTenants = tenants.filter((t) => hires.some((h) => h.tenant_id === t.id));
  const scopeTabs = [{ id: null as string | null, name: "Semua tenant" }, ...hiredTenants.map((t) => ({ id: t.id, name: t.name }))];
  if (scope && !hiredTenants.some((t) => t.id === scope.id)) scopeTabs.push({ id: scope.id, name: scope.name });

  return (
    <>
      <nav className="text-[13px] text-[var(--ink-3)]"><Link href="/admin/karyawan" className="hover:text-[var(--ink)]">Karyawan AI</Link> <span aria-hidden>/</span> {emp.name}</nav>

      <header className="flex flex-wrap items-start gap-5">
        <Avatar name={emp.name} color={emp.color} size={64} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[30px] font-semibold leading-tight tracking-tight">{emp.name}</h1>
            <Pill tone={st.tone}>{st.t}</Pill>
            <Pill tone="violet">Divisi {team ? team.division : "Konsultasi & Rekrutmen"}</Pill>
          </div>
          <p className="text-[15px] font-medium text-[var(--ink-2)]">{emp.role}</p>
          <p className="mt-1 max-w-3xl text-sm leading-relaxed text-[var(--ink-3)]">{emp.job}</p>
        </div>
        <a href="#minta" className="btn-ghost">Minta perubahan</a>
      </header>
      <ErrorNote error={tenantsQ.error ?? runsQ.error ?? versionsQ.error ?? usageQ.error} />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Direkrut" value={`${usage ? usage.hired + usage.trial : hires.length} tenant`} note={usage?.trial ? `${usage.trial} di antaranya masih uji coba` : hires.length ? hires.map((h) => h.tenant_name).join(", ") : "Belum ada tenant"} />
        <Stat label="Kerja 30 hari" value={credits(usage?.runs_30d)} tone={usage?.failed_30d ? "bad" : undefined} note={usage?.failed_30d ? `${usage.failed_30d} gagal` : "Tanpa kegagalan"} />
        <Stat label="Kredit 30 hari" value={credits(usage?.credits_30d)} note="Hanya kerja yang berhasil" />
        <Stat label="Biaya AI 30 hari" value={rupiah(usage?.cost_idr_30d)} note={`Model sekarang: ${active?.model_route ?? globalActive?.model_route ?? defaultRoute}`} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-6">
          <section className="rounded-2xl border border-[var(--brand-line)] bg-white p-5 md:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold">Ubah langsung</h2>
                <p className="mt-0.5 max-w-xl text-sm text-[var(--ink-3)]">Gaya, aturan, dan model {emp.name}. Setelah Bapak lihat perubahannya dan menekan Terapkan, kerja berikutnya langsung memakai versi baru.</p>
              </div>
              {active ? <Pill tone="teal">Versi {active.version} aktif</Pill> : <Pill tone="gray">Masih bawaan</Pill>}
            </div>

            <div className="mt-4 flex flex-wrap gap-1.5" role="tablist" aria-label="Berlaku untuk">
              {scopeTabs.map((t) => {
                const on = (t.id ?? null) === (scope?.id ?? null);
                return (
                  <Link key={t.id ?? "all"} role="tab" aria-selected={on} href={t.id ? `/admin/karyawan/${id}?scope=${t.id}` : `/admin/karyawan/${id}`}
                    className={`rounded-full px-3 py-1.5 text-[13px] ${on ? "bg-[var(--ink)] text-white" : "bg-[#F1F3F2] text-[var(--ink-2)] hover:bg-[#E7EAE8]"}`}>{t.name}</Link>
                );
              })}
            </div>
            <p className="mt-2 text-xs text-[var(--ink-3)]">
              {scope ? <>Khusus {scope.name}. Ditambahkan setelah arahan untuk semua tenant{globalActive ? ` (versi ${globalActive.version})` : ""}.</> : <>Berlaku untuk semua tenant yang merekrut {emp.name}.</>}
            </p>

            <div className="mt-5">
              {emp.agents.length ? (
                <LiveEditor key={scope?.id ?? "all"} employeeId={id} tenantId={scope?.id ?? null} name={emp.name}
                  current={active?.instructions ?? ""} currentRoute={active?.model_route ?? null} defaultRoute={defaultRoute} suggestions={suggestions} />
              ) : (
                <p className="rounded-xl bg-[#FAFBFA] p-4 text-sm text-[var(--ink-3)]">{emp.name} belum dibangun, jadi belum ada yang bisa diubah langsung. Tulis yang Bapak mau di Minta perubahan, kami jadikan bagian dari pembangunannya.</p>
              )}
            </div>

            {versions.length > 0 && (
              <div className="mt-6 border-t border-[#EEF0EE] pt-5">
                <h3 className="text-sm font-semibold">Riwayat versi</h3>
                <ol className="mt-3 space-y-2">
                  {versions.slice(0, 8).map((v, i) => (
                    <li key={v.id} className="flex flex-wrap items-start gap-3 rounded-xl border border-[#EEF0EE] p-3">
                      <span className={`grid h-7 w-9 shrink-0 place-items-center rounded-md text-xs font-semibold ${i === 0 ? "bg-[var(--brand)] text-white" : "bg-[#F1F3F2] text-[var(--ink-2)]"}`}>v{v.version}</span>
                      <div className="min-w-0 flex-1 text-sm">
                        <p className="text-xs text-[var(--ink-3)]">{when(v.created_at)}{v.note ? ` · ${v.note}` : ""}{v.model_route ? ` · model ${v.model_route}` : ""}</p>
                        <p className="mt-0.5 line-clamp-2 whitespace-pre-line text-[var(--ink-2)]">{v.instructions || <span className="text-[var(--ink-3)]">Tanpa arahan tambahan</span>}</p>
                      </div>
                      {i === 0 ? <span className="text-xs font-medium text-[var(--brand)]">Aktif</span> : (
                        <form action={restoreEmployeeVersion.bind(null, id, v.id)}><button className="btn-ghost px-3 py-1.5 text-xs">Pulihkan</button></form>
                      )}
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </section>

          <section className="space-y-3">
            <h2 className="text-[22px] font-semibold">Kerja terbaru</h2>
            <div className={tableWrap}>
              <table className="w-full text-sm">
                <thead><tr><th className={th}>Waktu</th><th className={th}>Tenant</th><th className={th}>Tugas</th><th className={th}>Model</th><th className={th}>Kredit</th><th className={th}>Biaya</th><th className={th}>Hasil</th></tr></thead>
                <tbody>
                  {runs.map((r, i) => (
                    <tr key={i}>
                      <td className={`${td} whitespace-nowrap text-[var(--ink-3)]`}>{when(r.created_at)}</td>
                      <td className={td}><Link href={`/admin/tenant/${r.tenant_id}`} className="hover:text-[var(--brand)]">{r.tenant_name}</Link></td>
                      <td className={`${td} font-mono text-xs`}>{r.agent}</td>
                      <td className={`${td} max-w-[180px] truncate font-mono text-xs text-[var(--ink-3)]`} title={r.model ?? ""}>{r.model ?? "-"}</td>
                      <td className={`${td} tabular-nums`}>{credits(r.credits)}</td>
                      <td className={`${td} tabular-nums`}>{rupiah(r.cost_idr)}</td>
                      <td className={td}>{r.ok ? <Pill tone="teal">Berhasil</Pill> : <span title={r.error ?? ""}><Pill tone="red">Gagal</Pill></span>}</td>
                    </tr>
                  ))}
                  {!runs.length && <tr><td colSpan={7} className={`${td} text-[var(--ink-3)]`}>Belum ada kerja tercatat.</td></tr>}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        <aside className="space-y-4">
          <section id="minta" className="scroll-mt-6 rounded-2xl border border-[var(--brand-line)] bg-white p-5">
            <h2 className="text-base font-semibold">Minta perubahan</h2>
            <p className="mt-0.5 text-xs leading-relaxed text-[var(--ink-3)]">Untuk tampilan, fitur, atau skill baru yang butuh kode. Kami kerjakan sebagai PR dan Bapak setujui dulu sebelum live.</p>
            <div className="mt-4"><RequestForm area={`Karyawan AI · ${emp.name}`} pageUrl={`/admin/karyawan/${id}`} compact /></div>
            {(reqQ.data ?? []).length > 0 && (
              <ul className="mt-4 space-y-1.5 border-t border-[#EEF0EE] pt-3 text-sm">
                {(reqQ.data as { id: string; title: string; status: string }[]).map((r) => (
                  <li key={r.id}><Link href={`/admin/permintaan#${r.id}`} className="hover:text-[var(--brand)]">{r.title}</Link> <span className="text-xs text-[var(--ink-3)]">· {r.status}</span></li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-2xl border border-[var(--brand-line)] bg-white p-5 text-sm">
            <h2 className="text-base font-semibold">Alur kerja</h2>
            <Flow label="Menerima dari" list={people(emp.receivesFrom)} />
            <Flow label="Menyerahkan ke" list={people(emp.handsTo)} />
          </section>

          <section className="rounded-2xl border border-[var(--brand-line)] bg-white p-5 text-sm">
            <h2 className="text-base font-semibold">Skill & alat</h2>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {emp.agents.map((a) => <span key={a} className="rounded-md bg-[#F1F3F2] px-2 py-1 font-mono text-[11.5px]">{a}</span>)}
              {emp.jobs.filter((j) => !emp.agents.includes(j)).map((j) => <span key={j} className="rounded-md bg-[#F1F3F2] px-2 py-1 font-mono text-[11.5px]">{j}</span>)}
              {!emp.agents.length && !emp.jobs.length && <span className="text-[var(--ink-3)]">Belum ada</span>}
            </div>
            {emp.integrations.length > 0 && <ul className="mt-3 list-disc space-y-0.5 pl-5 text-[var(--ink-2)]">{emp.integrations.map((x) => <li key={x}>{x}</li>)}</ul>}
            <p className="mt-3 rounded-lg bg-[#FAFBFA] p-2.5 text-xs text-[var(--ink-3)]">Skill Registry menyusul: nanti skill bisa dinyalakan atau dimatikan per karyawan dari sini.</p>
          </section>

          {emp.agents.some((a) => REGISTRY[a]) && (
            <details className="rounded-2xl border border-[var(--brand-line)] bg-white p-5 text-sm">
              <summary className="cursor-pointer text-base font-semibold">Instruksi dasar (kode)</summary>
              <p className="mt-2 text-xs text-[var(--ink-3)]">Bagian tetap dari kode. Arahan di Ubah langsung ditambahkan setelahnya. Mengubah bagian ini lewat Minta perubahan.</p>
              {emp.agents.filter((a) => REGISTRY[a]).map((a) => (
                <div key={a} className="mt-3">
                  <p className="font-mono text-[11.5px] text-[var(--ink-3)]">{a} · tier {REGISTRY[a].tier}</p>
                  <pre className="mt-1 max-h-72 overflow-auto whitespace-pre-wrap rounded-lg bg-[#0B1512] p-3 text-[11.5px] leading-relaxed text-[#D7E3DE]">{REGISTRY[a].system(SAMPLE)}</pre>
                </div>
              ))}
            </details>
          )}
        </aside>
      </div>
    </>
  );
}

function Flow({ label, list }: { label: string; list: { id: string; name: string; color: string; role: string }[] }) {
  return (
    <div className="mt-3">
      <p className="text-xs text-[var(--ink-3)]">{label}</p>
      {list.length ? (
        <ul className="mt-1.5 space-y-1.5">
          {list.map((e) => (
            <li key={e.id}><Link href={`/admin/karyawan/${e.id}`} className="flex items-center gap-2 hover:text-[var(--brand)]"><Avatar name={e.name} color={e.color} size={22} /><span className="font-medium">{e.name}</span><span className="truncate text-xs text-[var(--ink-3)]">{e.role}</span></Link></li>
          ))}
        </ul>
      ) : <p className="mt-1 text-[var(--ink-3)]">-</p>}
    </div>
  );
}
