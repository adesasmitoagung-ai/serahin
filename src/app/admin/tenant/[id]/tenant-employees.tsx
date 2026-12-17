import { ActionForm } from "@/components/action-form";
import type { supabaseServer } from "@/lib/supabase/server";
import { EMPLOYEES, teamOf } from "@/lib/workforce/catalog";
import { Pill, Section, tableWrap, td, th } from "../../parts";
import { setTenantEmployee } from "./employee-actions";

type Supa = Awaited<ReturnType<typeof supabaseServer>>;
type Row = { employee_id: string; status: string; source: string; starts_at: string; ends_at: string | null };

const STATUS: Record<string, { text: string; tone: "teal" | "amber" | "gray" | "blue" }> = {
  active: { text: "Aktif", tone: "teal" }, trial: { text: "Masa coba", tone: "blue" },
  paused: { text: "Dijeda", tone: "amber" }, cancelled: { text: "Dilepas", tone: "gray" },
};
/** Sama dengan app.employee_active: trial/aktif dan belum lewat masa berlaku. */
function isOn(r?: Row): boolean {
  return !!r && (r.status === "active" || r.status === "trial") && (!r.ends_at || new Date(r.ends_at).getTime() > new Date().getTime());
}
const SOURCE: Record<string, string> = { manual: "Pusat Kendali", billing: "Pembayaran", backfill: "Awal", promo: "Promo" };

/**
 * Karyawan AI satu tenant: siapa yang direkrut, dan tombol rekrut / jeda / lepas. Menu dashboard klien ikut berubah
 * karena fitur tampil bila minimal satu karyawan pemiliknya aktif.
 */
export async function TenantEmployees({ supabase, tenantId }: { supabase: Supa; tenantId: string }) {
  const { data, error } = await supabase.rpc("admin_tenant_employees", { p_tenant: tenantId });
  // Migrasi 000038 belum diterapkan: bagian ini disembunyikan.
  if (error) return null;
  const rows = new Map(((data ?? []) as Row[]).map((r) => [r.employee_id, r]));
  const list = EMPLOYEES.filter((e) => e.team && (e.status !== "soon" || rows.has(e.id)));
  const on = list.filter((e) => isOn(rows.get(e.id))).length;
  const act = (employee: string, status: string, label: string, ghost = false) => (
    <ActionForm key={status} action={setTenantEmployee.bind(null, tenantId)} compact submit={label}
      className={`inline-flex items-center gap-2 ${ghost ? "[&_.btn]:border [&_.btn]:border-[var(--brand-line)] [&_.btn]:bg-white [&_.btn]:text-[var(--ink)] [&_.btn]:hover:bg-[var(--brand-soft)]" : ""} [&_.btn]:px-3 [&_.btn]:py-1.5 [&_.btn]:text-xs`}>
      <input type="hidden" name="employee" value={employee} />
      <input type="hidden" name="status" value={status} />
    </ActionForm>
  );
  return (
    <Section title="Karyawan AI di tenant ini" aside={`${on} aktif dari ${list.length} yang sudah dibangun`}>
      <p className="text-sm text-[var(--ink-3)]">
        Rekrut atau lepas di sini. Menu dashboard klien ikut berubah: fitur tampil bila minimal satu karyawan pemiliknya aktif.
        Karyawan yang dijeda tidak bekerja dan fiturnya hilang dari menu klien, datanya tetap tersimpan.
      </p>
      <div className={tableWrap}>
        <table className="w-full text-sm">
          <thead><tr><th className={th}>Karyawan</th><th className={th}>Tim</th><th className={th}>Status</th><th className={th}>Sumber</th><th className={th}>Aksi</th></tr></thead>
          <tbody>
            {list.map((e) => {
              const r = rows.get(e.id);
              const s = r ? STATUS[r.status] ?? STATUS.cancelled : null;
              const buildable = e.status !== "soon";
              return (
                <tr key={e.id}>
                  <td className={td}>
                    <div className="font-medium">{e.name} {e.status === "beta" && <Pill tone="violet">beta</Pill>}</div>
                    <div className="text-xs text-[var(--ink-3)]">{e.role}</div>
                  </td>
                  <td className={td}>{e.team ? teamOf(e.team).name : "-"}</td>
                  <td className={td}>{s ? <Pill tone={s.tone}>{s.text}</Pill> : <Pill>Belum direkrut</Pill>}</td>
                  <td className={td}>{r ? SOURCE[r.source] ?? r.source : "-"}</td>
                  <td className={td}>
                    <div className="flex flex-wrap gap-2">
                      {!buildable ? <span className="text-xs text-[var(--ink-3)]">Belum dibangun</span>
                        : isOn(r) ? [act(e.id, "paused", "Jeda", true), act(e.id, "cancelled", "Lepas", true)]
                        : [act(e.id, "active", r ? "Rekrut lagi" : "Rekrut")]}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Section>
  );
}
