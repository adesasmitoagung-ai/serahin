import { requireAdmin } from "@/lib/admin/auth";
import { EMPLOYEES } from "@/lib/workforce/catalog";
import { setSkillStage } from "../actions";

type Skill = {
  key: string; name: string; channel: string; summary: string; owners: string[]; mode: "otomatis" | "draf";
  credits_note: string; stage: "aktif" | "beta" | "rencana" | "mati"; phase: number; version: number; updated_at: string | null;
};

const STAGE_CLS: Record<Skill["stage"], string> = {
  aktif: "!bg-emerald-50 !text-emerald-800",
  beta: "!bg-sky-50 !text-sky-800",
  rencana: "",
  mati: "!bg-red-50 !text-red-700",
};
const PHASE: Record<number, string> = { 1: "Tahap 1: posting dengan approve", 2: "Tahap 2: balas komentar & DM", 3: "Tahap 3" };
const nameOf = (id: string) => EMPLOYEES.find((e) => e.id === id)?.name ?? id;

/**
 * Skill Registry: skill per kanal (mulai Instagram) yang dijalankan karyawan AI, dengan pemilik, cara jalan,
 * perkiraan kredit, dan tahap. Tahap di sini keputusan global Pusat Kendali; skill baru jalan bila kodenya sudah ada.
 */
export default async function SkillRegistry() {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.rpc("admin_skills");
  const skills = (data ?? []) as Skill[];
  const phases = [...new Set(skills.map((s) => s.phase))].sort();
  return (
    <>
      <div>
        <h1 className="text-[34px] font-semibold leading-tight">Skill Registry</h1>
        <p className="text-sm text-[var(--ink-3)]">Skill yang dipakai karyawan AI untuk mengurus media sosial tenant. Ubah tahap untuk menyalakan, menguji, atau mematikan skill di semua tenant.</p>
      </div>
      {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error.message.includes("function") ? "Migrasi Skill Registry (000033) belum diterapkan." : error.message}</p>}
      {phases.map((ph) => (
        <section key={ph} className="card overflow-x-auto">
          <h2 className="h2 mb-2">{PHASE[ph] ?? `Tahap ${ph}`}</h2>
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-[var(--ink-3)]"><tr><th>Skill</th><th>Karyawan</th><th>Cara jalan</th><th>Kredit</th><th>Tahap</th></tr></thead>
            <tbody>
              {skills.filter((s) => s.phase === ph).map((s) => (
                <tr key={s.key} className="border-t border-[var(--brand-line)] align-top">
                  <td className="py-2 pr-3">
                    <div className="font-medium">{s.name} <span className="font-mono text-[11px] text-[var(--ink-3)]">{s.key}</span></div>
                    <div className="text-xs text-[var(--ink-3)]">{s.summary}</div>
                  </td>
                  <td className="pr-3">{s.owners.map(nameOf).join(", ")}</td>
                  <td className="pr-3">{s.mode === "draf" ? "Draf, pemilik yang kirim" : "Otomatis"}</td>
                  <td className="pr-3 whitespace-nowrap">{s.credits_note || "-"}</td>
                  <td>
                    <form action={setSkillStage.bind(null, s.key)} className="flex items-center gap-1.5">
                      <span className={`badge ${STAGE_CLS[s.stage]}`}>{s.stage}</span>
                      <select name="stage" defaultValue={s.stage} className="input mt-0 w-28 py-1 text-xs" aria-label={`Tahap ${s.name}`}>
                        <option value="aktif">aktif</option><option value="beta">beta</option><option value="rencana">rencana</option><option value="mati">mati</option>
                      </select>
                      <button className="btn-ghost text-xs">Simpan</button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
    </>
  );
}
