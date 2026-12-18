import { ActionForm } from "@/components/action-form";
import type { supabaseServer } from "@/lib/supabase/server";
import {
  FEATURES, GROUP_LABEL, STUDIO_MODES, STUDIO_TOOLS, featureState, resolveStage, studioModeState, tenantMenu, toStates,
  type Feature, type Resolved,
} from "@/lib/workspace/features";
import { EMPLOYEES } from "@/lib/workforce/catalog";
import { Pill, Section, tableWrap, td, th } from "../parts";
import { saveTenantBusiness, saveTenantFeatures } from "./actions";
import { BUSINESS_KINDS, BUSINESS_LABEL, VOCAB, isBusinessKind } from "@/lib/workspace/vocab";
import { teamRoster } from "@/lib/workspace/roster";
import { TeamSidebar } from "@/components/team-sidebar";

type Supa = Awaited<ReturnType<typeof supabaseServer>>;
const RESULT: Record<Resolved, { text: string; tone: "teal" | "amber" | "gray" }> = {
  on: { text: "Tampil", tone: "teal" }, soon: { text: "Segera", tone: "amber" }, off: { text: "Tidak tampil", tone: "gray" },
};

/** Fitur satu tenant di Pusat Kendali: pengecualian per tenant + pratinjau menu persis seperti yang dilihat klien. */
export async function TenantFeatures({ supabase, tenantId }: { supabase: Supa; tenantId: string }) {
  const [st, tf, inp, biz] = await Promise.all([
    supabase.rpc("admin_feature_stages"),
    supabase.rpc("admin_tenant_features", { p_tenant: tenantId }),
    supabase.rpc("admin_tenant_menu_inputs", { p_tenant: tenantId }),
    supabase.rpc("admin_tenant_business", { p_tenant: tenantId }),
  ]);
  // Migrasi 000029 belum diterapkan: pilihan jenis bisnis disembunyikan, pratinjau memakai kosakata umum.
  const business = biz.error ? null : isBusinessKind(biz.data) ? biz.data : "umum";
  const vocab = VOCAB[business ?? "umum"];
  // Migrasi 000027 belum diterapkan: bagian ini disembunyikan, menu tenant memakai tahap bawaan.
  if (st.error || tf.error || inp.error) return null;
  const overrides = new Map(((tf.data ?? []) as { key: string; enabled: boolean }[]).map((r) => [r.key, r.enabled]));
  const states = toStates([...((st.data ?? []) as { key: string; stage: string }[]), ...((tf.data ?? []) as { key: string; enabled: boolean }[])]);
  const globalOnly = toStates((st.data ?? []) as { key: string; stage: string }[]);
  const row = ((inp.data ?? []) as { employees: string[] | null; launch_date: string | null }[])[0];
  const active = new Set(row?.employees ?? []);
  const menu = tenantMenu(active, states, { launchDate: row?.launch_date });
  const modes = STUDIO_MODES.map((m) => ({ m, s: studioModeState(m, states) })).filter((x) => x.s !== "off");

  const why = (f: Feature): string | null => {
    if (f.needs === "launch_date" && !row?.launch_date) return "tanggal launch belum diisi";
    if (f.owners.length && !f.owners.some((id) => active.has(id)))
      return `${f.owners.map((id) => EMPLOYEES.find((e) => e.id === id)?.name ?? id).join("/")} tidak aktif`;
    return null;
  };
  const select = (key: string, label: string) => {
    const cur = overrides.has(key) ? (overrides.get(key) ? "on" : "off") : "";
    return (
      <>
        <input type="hidden" name={`prev:${key}`} value={cur} />
        <select name={`t:${key}`} defaultValue={cur} aria-label={`Pengaturan ${label} untuk tenant ini`} className="input mt-0 w-48">
          <option value="">Ikut pengaturan global</option>
          <option value="on">Nyalakan untuk tenant ini</option>
          <option value="off">Matikan untuk tenant ini</option>
        </select>
      </>
    );
  };

  return (
    <div id="fitur" className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
      {business && (
        <Section title="Jenis bisnis" aside="Menentukan istilah di dashboard tenant">
          <ActionForm action={saveTenantBusiness.bind(null, tenantId)} submit="Simpan jenis bisnis">
            <label className="label max-w-md">Jenis bisnis
              <select name="business" defaultValue={business} className="input">
                {BUSINESS_KINDS.map((k) => <option key={k} value={k}>{BUSINESS_LABEL[k]}</option>)}
              </select>
              <span className="mt-1 block text-xs font-normal text-[var(--ink-3)]">Contoh istilah: {vocab.produk}, {vocab.pelanggan}, {vocab.pemilik}. Pemilik tenant juga bisa mengubahnya di Pengaturan.</span>
            </label>
          </ActionForm>
        </Section>
      )}

      <Section title="Fitur untuk tenant ini" aside="Pengecualian dari Katalog fitur">
        <ActionForm action={saveTenantFeatures.bind(null, tenantId)} submit="Simpan fitur tenant ini">
          <div className={tableWrap}>
            <table className="w-full text-sm">
              <thead><tr><th className={th}>Fitur</th><th className={th}>Global</th><th className={th}>Tenant ini</th><th className={th}>Hasil</th></tr></thead>
              <tbody>
                {FEATURES.filter((f) => !f.locked).map((f) => {
                  const r = row?.launch_date || f.needs !== "launch_date" ? featureState(f, active, states) : "off";
                  const g = resolveStage(f.key, f.stage, globalOnly);
                  const reason = why(f);
                  return (
                    <tr key={f.key}>
                      <th scope="row" className={`${td} font-normal`}><span className="font-semibold">{f.label}</span>{reason && <div className="text-xs text-[var(--ink-3)]">{reason}</div>}</th>
                      <td className={td}><Pill tone={RESULT[g].tone}>{RESULT[g].text}</Pill></td>
                      <td className={td}>{select(f.key, f.label)}</td>
                      <td className={td}><Pill tone={RESULT[r].tone}>{RESULT[r].text}</Pill></td>
                    </tr>
                  );
                })}
                <tr><th colSpan={4} scope="colgroup" className={`${td} bg-[var(--ground)] text-left text-xs font-semibold uppercase tracking-wide text-[var(--ink-3)]`}>Cara produksi video & alat Studio</th></tr>
                {[...STUDIO_MODES, ...STUDIO_TOOLS].map((m) => {
                  const r = studioModeState(m, states);
                  const g = resolveStage(m.key, m.stage, globalOnly);
                  return (
                    <tr key={m.key}>
                      <th scope="row" className={`${td} font-normal`}><span className="font-semibold">{m.label}</span>{!m.ready && <div className="text-xs text-[var(--ink-3)]">mesin belum dibangun</div>}</th>
                      <td className={td}><Pill tone={RESULT[g].tone}>{RESULT[g].text}</Pill></td>
                      <td className={td}>{select(m.key, m.label)}</td>
                      <td className={td}><Pill tone={RESULT[r].tone}>{RESULT[r].text}</Pill></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </ActionForm>
      </Section>

      <Section title="Lihat sebagai tenant">
        <div className="card flex flex-col gap-3 text-sm">
          <p className="text-xs text-[var(--ink-3)]">Menu yang dilihat klien sekarang (sebelum perubahan yang belum disimpan).</p>
          {menu.map(({ group, items }) => (
            <div key={group} className={group === "hari_ini" ? "" : "order-3"}>
              <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--ink-3)]">{GROUP_LABEL[group]}</div>
              <ul className="mt-1 space-y-0.5">
                {items.map(({ feature, state }) => (
                  <li key={feature.key} className={`flex justify-between rounded-lg px-2 py-1 ${state === "soon" ? "text-[var(--ink-3)]" : ""}`}>
                    {feature.label}{state === "soon" && <span className="text-[11px] font-semibold">Segera</span>}
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <div className="order-4 border-y border-[var(--brand-line)] py-3">
            <TeamSidebar groups={teamRoster(active, undefined, vocab)} />
            <p className="mt-2 px-3 text-[11px] text-[var(--ink-3)]">Di dashboard klien, tim ini terlipat di bawah menu, dan tiap karyawan menampilkan status Bekerja / Menunggu Anda / Siaga dari data tenant itu sendiri.</p>
          </div>
          <div className="order-5">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--ink-3)]">Cara buat video</div>
            <ul className="mt-1 space-y-0.5">
              {modes.map(({ m, s }) => (
                <li key={m.key} className={`flex justify-between rounded-lg px-2 py-1 ${s === "soon" ? "text-[var(--ink-3)]" : ""}`}>
                  {m.label}{s === "soon" && <span className="text-[11px] font-semibold">Segera</span>}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Section>
    </div>
  );
}
