import Link from "next/link";
import { credits, requireAdmin, rupiah } from "@/lib/admin/auth";
import { EMPLOYEES, TEAMS, type Employee } from "@/lib/workforce/catalog";
import { Avatar } from "../nav";
import { ErrorNote, PageHeader, Pill, Stat, type EmployeeUsage } from "../parts";

const STATUS = { live: { t: "Bekerja", tone: "teal" }, beta: { t: "Beta", tone: "blue" }, soon: { t: "Segera hadir", tone: "gray" } } as const;

export default async function Karyawan() {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.rpc("admin_employee_usage");
  const usage = (data ?? []) as EmployeeUsage[];
  const u = (id: string) => usage.find((x) => x.employee_id === id);
  const live = EMPLOYEES.filter((e) => e.status !== "soon");
  const groups: { name: string; mission: string; list: Employee[] }[] = [
    ...TEAMS.map((t) => ({ name: t.name, mission: t.mission, list: EMPLOYEES.filter((e) => e.team === t.id) })),
    { name: "Pintu masuk", mission: "Menyambut klien baru dan menyusun tim AI yang cocok.", list: EMPLOYEES.filter((e) => e.team === null) },
  ].filter((g) => g.list.length);
  const total = (k: keyof EmployeeUsage) => usage.reduce((a, r) => a + Number(r[k] ?? 0), 0);

  return (
    <>
      <PageHeader title="Karyawan AI"
        intro="Satu katalog untuk semua tenant. Buka seorang karyawan untuk melihat kerjanya, mengubah gaya dan aturannya secara langsung, atau meminta fitur baru." />
      <ErrorNote error={error} />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Sudah bekerja" value={`${live.length} dari ${EMPLOYEES.length}`} note={`${EMPLOYEES.length - live.length} segera hadir`} />
        <Stat label="Kerja 30 hari" value={credits(total("runs_30d"))} note={total("failed_30d") ? `${total("failed_30d")} gagal` : undefined} />
        <Stat label="Kredit 30 hari" value={credits(total("credits_30d"))} />
        <Stat label="Biaya AI 30 hari" value={rupiah(total("cost_idr_30d"))} />
      </div>
      {groups.map((g) => (
        <section key={g.name} className="space-y-3">
          <div>
            <h2 className="text-[22px] font-semibold">{g.name}</h2>
            <p className="text-sm text-[var(--ink-3)]">{g.mission}</p>
          </div>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {g.list.map((e) => {
              const x = u(e.id);
              const st = STATUS[e.status];
              return (
                <Link key={e.id} href={`/admin/karyawan/${e.id}`}
                  className={`group rounded-2xl border border-[var(--brand-line)] bg-white p-4 transition hover:-translate-y-0.5 hover:shadow-[0_8px_24px_rgba(16,40,32,.08)] ${e.status === "soon" ? "opacity-75" : ""}`}>
                  <div className="flex items-start gap-3">
                    <Avatar name={e.name} color={e.color} size={40} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-semibold group-hover:text-[var(--brand)]">{e.name}</p>
                        <Pill tone={st.tone}>{st.t}</Pill>
                      </div>
                      <p className="truncate text-[13px] text-[var(--ink-3)]">{e.role}</p>
                    </div>
                  </div>
                  <p className="mt-3 line-clamp-2 text-[13px] leading-relaxed text-[var(--ink-2)]">{e.job}</p>
                  <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t border-[#EEF0EE] pt-3 text-xs text-[var(--ink-3)]">
                    <span><b className="font-semibold text-[var(--ink)]">{(x?.hired ?? 0) + (x?.trial ?? 0)}</b> tenant</span>
                    <span><b className="font-semibold text-[var(--ink)]">{credits(x?.runs_30d)}</b> kerja</span>
                    <span><b className="font-semibold text-[var(--ink)]">{credits(x?.credits_30d)}</b> kredit</span>
                    {x?.failed_30d ? <span className="text-red-700">{x.failed_30d} gagal</span> : null}
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      ))}
    </>
  );
}
