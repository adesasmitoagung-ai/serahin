import Link from "next/link";
import { notFound } from "next/navigation";
import { credits, requireAdmin, rupiah } from "@/lib/admin/auth";
import { ActionForm } from "@/components/action-form";
import { EMPLOYEES } from "@/lib/workforce/catalog";
import { saveTenantConfig, saveTenantVideo } from "../../actions";
import { saveCreditQuota } from "../../console-actions";
import { TenantFeatures } from "../../fitur/tenant-features";
import { TenantEmployees } from "./tenant-employees";
import { Progress, Section, Stat, tableWrap, td, th, type CreditRow, type TenantRow } from "../../parts";

type Usage = { employee_id: string; runs: number; failed: number; cost_idr: number; last_run_at: string | null };
type Config = { ai: object; research: object; avatar: object; quotas: object; monthly_cost_cap_idr: number | null; note: string | null };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const pretty = (v: object | null | undefined) => JSON.stringify(v ?? {}, null, 2);
const when = (s: string | null) => (s ? new Date(s).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "medium", timeStyle: "short" }) : "-");

const FIELDS: { key: keyof Config; label: string; help: string }[] = [
  { key: "ai", label: "Model AI tenant ini", help: "Kosongkan {} untuk ikut Model bawaan. Contoh override: {\"default\": \"apimart:claude-sonnet-5-5\"}" },
  { key: "research", label: "Riset otomatis", help: "Sumber, hashtag, keyword, budget riset per bulan." },
  { key: "avatar", label: "Avatar video", help: "Avatar dan suara HeyGen untuk AI Twin." },
  { key: "quotas", label: "Kuota konten harian", help: "Jumlah konten per format per hari." },
];

export default async function TenantDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { supabase } = await requireAdmin();
  const [t, u, c, k, vd] = await Promise.all([
    supabase.rpc("admin_tenants"),
    supabase.rpc("admin_tenant_usage", { p_tenant: id, p_days: 30 }),
    supabase.rpc("admin_tenant_config", { p_tenant: id }),
    supabase.rpc("admin_tenant_credits"),
    supabase.rpc("admin_tenant_video", { p_tenant: id }),
  ]);
  const tenant = ((t.data ?? []) as TenantRow[]).find((x) => x.id === id);
  if (!tenant) notFound();
  const usage = (u.data ?? []) as Usage[];
  const cfg = ((c.data ?? []) as Config[])[0];
  const cap = cfg?.monthly_cost_cap_idr ? Number(cfg.monthly_cost_cap_idr) : null;
  const credit = ((k.data ?? []) as CreditRow[]).find((x) => x.tenant_id === id);
  const error = u.error ?? c.error ?? k.error;
  // Missing until the SnapGen migration is applied: the section then stays hidden instead of erroring.
  const video = vd.error ? null : ((vd.data ?? {}) as { provider?: string; model?: string; resolution?: string });

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link href="/admin/tenant" className="text-[13px] text-[var(--ink-3)] hover:underline">← Tenant</Link>
          <h1 className="mt-1 text-[34px] font-semibold leading-tight">{tenant.name}</h1>
          <p className="text-sm text-[var(--ink-3)]">{tenant.slug} · {tenant.members} anggota tim · dibuat {when(tenant.created_at)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {/* Ruang kerja = fitur tenant yang sama dengan dashboard klien, dibuka dari Pusat Kendali. */}
          <Link href={`/admin/tenant/${id}/ruang`} className="btn">Buka ruang kerja di Pusat</Link>
          <Link href={`/t/${tenant.slug}`} className="btn-ghost">Lihat sebagai klien</Link>
        </div>
      </header>
      {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error.message}</p>}

      <div className="grid gap-3.5 [grid-template-columns:repeat(auto-fit,minmax(190px,1fr))]">
        <Stat label="Biaya AI bulan ini" value={rupiah(tenant.cost_idr_month)}
          note={cap ? `Batas ${rupiah(cap)} · terpakai ${Math.round((Number(tenant.cost_idr_month) / cap) * 100)}%` : "Belum ada batas biaya"}
          tone={cap && Number(tenant.cost_idr_month) >= cap * 0.8 ? "warn" : undefined} />
        <Stat label="Kredit bulan ini" value={`${credits(credit?.credits_month)}${credit?.quota ? ` / ${credits(credit.quota)}` : ""}`}
          note={credit?.quota ? `Nilai jual ${rupiah(credit.value_idr_month)}` : "Jatah belum diatur"}>
          <Progress value={Number(credit?.credits_month ?? 0)} max={credit?.quota ?? null} className="mt-3" />
          <ActionForm action={saveCreditQuota.bind(null, id)} compact submit="Simpan jatah" className="mt-3 flex flex-wrap items-center gap-2">
            <input name="quota" inputMode="numeric" defaultValue={credit?.quota ?? ""} placeholder={tenant.slug === "fight-for-it" ? "usulan 3000" : "jatah per bulan"} aria-label="Jatah kredit per bulan" className="input mt-0 w-32 tabular-nums" />
          </ActionForm>
        </Stat>
        <Stat label="Biaya 30 hari" value={rupiah(tenant.cost_idr_30d)} note={`${tenant.runs_30d} kerja`} />
        <Stat label="Karyawan AI aktif" value={`${tenant.employees_active}`} />
        <Stat label="Kerja terakhir" value={tenant.last_run_at ? when(tenant.last_run_at) : "Belum ada"} />
      </div>

      <Section title="Pemakaian per karyawan AI" aside="30 hari terakhir, biaya provider (modal)">
        <div className={tableWrap}>
          <table className="w-full text-sm">
            <thead><tr><th className={th}>Karyawan AI</th><th className={th}>Kerja</th><th className={th}>Gagal</th><th className={th}>Biaya</th><th className={th}>Terakhir</th></tr></thead>
            <tbody>
              {usage.map((r) => {
                const e = EMPLOYEES.find((x) => x.id === r.employee_id);
                return (
                  <tr key={r.employee_id}>
                    <th scope="row" className={`${td} font-normal`}>{e ? <Link href={`/admin/karyawan/${e.id}?scope=${id}`} className="font-semibold hover:text-[var(--brand)]" title={`Atur arahan ${e.name} khusus ${tenant.name}`}>{e.name}</Link> : <span className="font-semibold">Lainnya</span>}{e && <span className="text-xs text-[var(--ink-3)]"> · {e.role}</span>}</th>
                    <td className={td}>{r.runs}</td>
                    <td className={`${td} ${r.failed ? "text-red-700" : ""}`}>{r.failed}</td>
                    <td className={td}>{rupiah(r.cost_idr)}</td>
                    <td className={td}>{when(r.last_run_at)}</td>
                  </tr>
                );
              })}
              {!usage.length && <tr><td colSpan={5} className={`${td} text-[var(--ink-3)]`}>Belum ada kerja dalam 30 hari.</td></tr>}
            </tbody>
          </table>
        </div>
      </Section>

      <TenantEmployees supabase={supabase} tenantId={id} />

      <TenantFeatures supabase={supabase} tenantId={id} />

      {video && (
        <Section title="Mesin video AI" aside="Berlaku untuk video berikutnya">
          <ActionForm action={saveTenantVideo.bind(null, id)} submit="Simpan mesin video" className="card space-y-4">
            <div className="grid gap-4 md:grid-cols-3">
              <label className="label">Mesin
                <select name="provider" defaultValue={video.provider === "snapgen" ? "snapgen" : "apimart"} className="input">
                  <option value="apimart">APIMart Veo 3.1 Lite (bawaan, sekitar Rp5 ribu per klip 8 detik)</option>
                  <option value="snapgen">SnapGen Grok 1.5 Lite (4 kredit per klip 6 detik 720p, 12 kredit di 1080p; $10 = 1.000 kredit)</option>
                </select>
              </label>
              <label className="label">Resolusi
                <select name="resolution" defaultValue={video.resolution ?? "720p"} className="input">
                  <option value="480p">480p (SnapGen saja)</option>
                  <option value="720p">720p</option>
                  <option value="1080p">1080p</option>
                </select>
              </label>
              <label className="label">Model (opsional)
                <input name="model" defaultValue={video.model ?? ""} className="input font-mono" placeholder="kosong = bawaan · SnapGen: grok-1.5-lite (bawaan), seedance-2.0-mini, seedance-2.0" />
              </label>
            </div>
            <p className="text-xs text-[var(--ink-3)]">SnapGen (snapgen.ai) butuh kunci SnapGen di halaman Integrasi &amp; API Key dan akun berpaket berbayar. Model selain grok-1.5-lite dan seedance-… diabaikan untuk SnapGen. Grok 1.5 Lite: klip 6, 10, atau 15 detik. Harga dari daftar kredit snapgen.ai, Desember 2026.</p>
          </ActionForm>
        </Section>
      )}

      <Section title="Batas biaya dan pengaturan dari tim serahin" aside="Tenant tidak bisa mengubah bagian ini">
        <ActionForm action={saveTenantConfig.bind(null, id)} submit="Simpan pengaturan tenant" className="card space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <label className="label">Batas biaya AI per bulan (Rp)
              <input name="cap" inputMode="numeric" defaultValue={cap ?? ""} className="input" placeholder="kosong = tanpa batas" />
              <span className="mt-1 block text-xs font-normal text-[var(--ink-3)]">Saat tercapai, kerja baru tenant ini berhenti sampai bulan depan atau batas dinaikkan.</span>
            </label>
            <label className="label">Catatan internal
              <input name="note" defaultValue={cfg?.note ?? ""} className="input" placeholder="mis. paket managed Rp20 jt" />
            </label>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {FIELDS.map((f) => (
              <label key={f.key} className="label">{f.label}
                <textarea name={f.key} rows={7} spellCheck={false} defaultValue={pretty(cfg?.[f.key] as object)} className="input font-mono text-xs" />
                <span className="mt-1 block text-xs font-normal text-[var(--ink-3)]">{f.help}</span>
              </label>
            ))}
          </div>
        </ActionForm>
      </Section>
    </>
  );
}
