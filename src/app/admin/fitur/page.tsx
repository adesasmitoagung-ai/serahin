import Link from "next/link";
import { requireAdmin } from "@/lib/admin/auth";
import { ActionForm } from "@/components/action-form";
import { EMPLOYEES } from "@/lib/workforce/catalog";
import { FEATURES, GROUP_LABEL, INTERNAL, STAGES, STAGE_HINT, STAGE_LABEL, STUDIO_MODES, STUDIO_TOOLS, type FeatureGroup, type Stage } from "@/lib/workspace/features";
import { ErrorNote, PageHeader, Pill, Section, tableWrap, td, th, type TenantRow } from "../parts";
import { saveFeatureStages } from "./actions";

type StageRow = { key: string; stage: Stage; updated_at: string };
const TONE: Record<Stage, "teal" | "blue" | "amber" | "gray"> = { aktif: "teal", beta: "blue", segera: "amber", mati: "gray" };
const ownerNames = (ids: string[]) => ids.map((id) => EMPLOYEES.find((e) => e.id === id)?.name ?? id).join(", ");

/** Satu baris pengaturan: tahap bawaan dari kode, tahap yang berlaku, dan pilihan untuk menimpanya. */
function StageRow({ k, label, hint, base, current, note }: { k: string; label: string; hint: string; base: Stage; current?: Stage; note?: React.ReactNode }) {
  const now = current ?? base;
  return (
    <tr>
      <th scope="row" className={`${td} font-normal`}>
        <div className="font-semibold">{label}</div>
        <div className="text-xs text-[var(--ink-3)]">{hint}</div>
        {note && <div className="mt-1 text-xs text-[var(--ink-3)]">{note}</div>}
      </th>
      <td className={td}><Pill tone={TONE[now]}>{STAGE_LABEL[now]}</Pill>{current && <div className="mt-1 text-xs text-[var(--ink-3)]">bawaan: {STAGE_LABEL[base]}</div>}</td>
      <td className={td}>
        <input type="hidden" name={`prev:${k}`} value={current ?? "bawaan"} />
        <select name={`stage:${k}`} defaultValue={current ?? "bawaan"} aria-label={`Tahap ${label}`} className="input mt-0 w-44">
          <option value="bawaan">Bawaan ({STAGE_LABEL[base]})</option>
          {STAGES.map((s) => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}
        </select>
      </td>
    </tr>
  );
}

export default async function KatalogFitur() {
  const { supabase } = await requireAdmin();
  const [{ data, error }, t] = await Promise.all([supabase.rpc("admin_feature_stages"), supabase.rpc("admin_tenants")]);
  const stages = new Map(((data ?? []) as StageRow[]).map((r) => [r.key, r.stage]));
  const tenants = (t.data ?? []) as TenantRow[];
  const head = <thead><tr><th className={th}>Fitur</th><th className={th}>Berlaku sekarang</th><th className={th}>Atur untuk semua tenant</th></tr></thead>;

  return (
    <>
      <PageHeader eyebrow="Pusat Kendali" title="Katalog fitur"
        intro="Satu daftar fitur untuk semua tenant. Tahap di sini berlaku untuk semua tenant; pengecualian per tenant diatur di halaman tiap tenant. Fitur yang dimatikan juga ditolak di server, bukan hanya disembunyikan dari menu." />
      <ErrorNote error={error ? { message: `${error.message}. Migrasi katalog fitur (000027) mungkin belum diterapkan; semua fitur memakai tahap bawaan.` } : null} />

      <div className="card grid gap-3 text-sm md:grid-cols-4">
        {STAGES.map((s) => (
          <div key={s}><Pill tone={TONE[s]}>{STAGE_LABEL[s]}</Pill><p className="mt-1 text-xs text-[var(--ink-3)]">{STAGE_HINT[s]}</p></div>
        ))}
      </div>

      <ActionForm action={saveFeatureStages} submit="Simpan untuk semua tenant" className="space-y-8">
        <Section title="Menu tenant" aside="Tampil ke klien di /t/<slug>">
          <div className={tableWrap}>
            <table className="w-full text-sm">
              {head}
              <tbody>
                {(Object.keys(GROUP_LABEL) as FeatureGroup[]).flatMap((g) => [
                  <tr key={g}><th colSpan={3} scope="colgroup" className={`${td} bg-[var(--ground)] text-left text-xs font-semibold uppercase tracking-wide text-[var(--ink-3)]`}>{GROUP_LABEL[g]}</th></tr>,
                  ...FEATURES.filter((f) => f.group === g).map((f) => f.locked ? (
                    <tr key={f.key}>
                      <th scope="row" className={`${td} font-normal`}><div className="font-semibold">{f.label}</div><div className="text-xs text-[var(--ink-3)]">{f.hint}</div></th>
                      <td className={td}><Pill tone="teal">Selalu aktif</Pill></td>
                      <td className={`${td} text-xs text-[var(--ink-3)]`}>Dibutuhkan semua tenant, tidak bisa dimatikan.</td>
                    </tr>
                  ) : (
                    <StageRow key={f.key} k={f.key} label={f.label} hint={f.hint} base={f.stage} current={stages.get(f.key)}
                      note={[f.owners.length ? `Muncul bila ${ownerNames(f.owners)} aktif` : "", f.needs === "launch_date" ? "Muncul bila tenant mengisi tanggal launch" : "", f.inMenu === false ? "Tidak di menu kiri; dibuka dari halaman lain atau tautan langsung" : ""].filter(Boolean).join(" · ") || undefined} />
                  )),
                ])}
              </tbody>
            </table>
          </div>
        </Section>

        <Section title="Cara produksi video & alat Studio" aside="Pilihan di Buat video dan Perpustakaan aset">
          <div className={tableWrap}>
            <table className="w-full text-sm">
              {head}
              <tbody>
                {[...STUDIO_MODES, ...STUDIO_TOOLS].map((m) => (
                  <StageRow key={m.key} k={m.key} label={m.label} hint={m.hint} base={m.stage} current={stages.get(m.key)}
                    note={m.ready ? "Mesin sudah ada" : "Mesin belum dibangun: walau dinyalakan, tenant melihat label Segera"} />
                ))}
              </tbody>
            </table>
          </div>
        </Section>
      </ActionForm>

      <Section title="Khusus Pusat Kendali" aside="Tidak pernah tampil ke tenant">
        <div className={tableWrap}>
          <table className="w-full text-sm">
            <tbody>
              {INTERNAL.map((i) => (
                <tr key={i.label}>
                  <th scope="row" className={`${td} font-normal`}><Link href={i.href} className="font-semibold hover:text-[var(--brand)]">{i.label}</Link></th>
                  <td className={`${td} text-[var(--ink-3)]`}>{i.hint}</td>
                  <td className={td}><Pill tone="violet">Internal</Pill></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section title="Pengecualian per tenant" aside="Nyalakan beta atau matikan fitur untuk satu tenant">
        <div className="flex flex-wrap gap-2">
          {tenants.map((x) => <Link key={x.id} href={`/admin/tenant/${x.id}#fitur`} className="btn-ghost">{x.name}</Link>)}
        </div>
      </Section>
    </>
  );
}
