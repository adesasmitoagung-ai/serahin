import Link from "next/link";
import { credits, monthLabel, requireAdmin, rupiah, when } from "@/lib/admin/auth";
import { ActionForm } from "@/components/action-form";
import { saveCreditQuota, saveCreditSetting } from "../console-actions";
import { ErrorNote, PageHeader, Pill, Progress, Stat, tableWrap, td, th, type CreditRow, type StudioUsage, type TenantRow } from "../parts";

type Setting = { name: string; label: string; purpose: string; value: string | null; updated_at: string | null; category?: string };

/** Fallbacks the database uses when a credit setting is empty (blueprint proposal, not yet decided). */
const CREDIT_DEFAULT: Record<string, { value: string; unit: string; label: string; hint: string }> = {
  CREDIT_PRICE_IDR: { value: "100", unit: "Rp per kredit", label: "Harga 1 kredit", hint: "Nilai jual satu kredit ke tenant." },
  CREDIT_TEXT_MARKUP: { value: "3", unit: "× biaya AI", label: "Markup kerja teks & riset", hint: "Kredit = biaya AI × markup ÷ harga kredit." },
  CREDIT_PER_IMAGE: { value: "30", unit: "kredit / gambar", label: "Satu gambar", hint: "Dipotong per gambar yang berhasil." },
  CREDIT_PER_VIDEO: { value: "150", unit: "kredit / video", label: "Satu video", hint: "Dipotong per video yang berhasil." },
  CREDIT_PER_VOICE: { value: "5", unit: "kredit / scene", label: "Suara narator Studio", hint: "Per scene video hemat. Scene = 1 gambar + 1 suara (30 + 5 = 35 kredit)." },
  CREDIT_PER_IG_POST: { value: "2", unit: "kredit / posting", label: "Posting Instagram", hint: "Per posting yang berhasil tayang lewat API (foto, reels, carousel, story)." },
};
const ORDER = Object.keys(CREDIT_DEFAULT);

export default async function Kredit() {
  const { supabase } = await requireAdmin();
  const [settings, tenants, rows, su] = await Promise.all([
    supabase.rpc("admin_platform_settings"),
    supabase.rpc("admin_tenants"),
    supabase.rpc("admin_tenant_credits"),
    supabase.rpc("admin_studio_usage"),
  ]);
  const studio = su.error ? null : ((su.data ?? []) as StudioUsage[]);
  const cs = ((settings.data ?? []) as Setting[]).filter((s) => s.category === "kredit" || s.name in CREDIT_DEFAULT);
  const val = (n: string) => Number(cs.find((s) => s.name === n)?.value || CREDIT_DEFAULT[n].value);
  const ts = (tenants.data ?? []) as TenantRow[];
  const cr = (rows.data ?? []) as CreditRow[];
  const sum = (k: keyof CreditRow) => cr.reduce((a, r) => a + Number(r[k] ?? 0), 0);
  const value = sum("value_idr_month"), cost = sum("cost_idr_month");
  const decided = cs.some((s) => s.updated_at);
  const price = val("CREDIT_PRICE_IDR");

  return (
    <>
      <PageHeader eyebrow={`Bulan ${monthLabel()}`} title="Kredit & pemakaian"
        intro="Setiap kerja karyawan AI yang berhasil memotong kredit tenant. Kerja yang gagal tidak dipotong. Harga di bawah bisa Bapak ubah kapan saja dan langsung dipakai untuk hitungan berikutnya." />
      <ErrorNote error={settings.error ?? tenants.error ?? rows.error} />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Kredit terpakai" value={credits(sum("credits_month"))} note={`Teks ${credits(sum("credits_text"))} · riset ${credits(sum("credits_research"))} · gambar ${credits(sum("credits_image"))} · video ${credits(sum("credits_video"))}`} />
        <Stat label="Nilai jual kredit" value={rupiah(value)} note={`Dengan harga ${rupiah(price)} per kredit`} />
        <Stat label="Biaya AI" value={rupiah(cost)} note="Yang kita bayar ke provider bulan ini" />
        <Stat label="Margin kotor" value={rupiah(value - cost)} tone={value - cost < 0 ? "bad" : "ok"} note={value ? `${Math.round(((value - cost) / value) * 100)}% dari nilai jual` : "Belum ada pemakaian"} />
      </div>

      <section className="rounded-2xl border border-[var(--brand-line)] bg-white p-5 md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">Harga kredit</h2>
          {decided ? <Pill tone="teal">Sudah diatur</Pill> : <Pill tone="amber">Usulan cetak biru, menunggu keputusan Bapak</Pill>}
        </div>
        <p className="mt-1 text-sm text-[var(--ink-3)]">Kosongkan kolom untuk kembali ke angka usulan. Contoh dengan angka sekarang: naskah yang biaya AI-nya {rupiah(1000)} memotong {credits((1000 * val("CREDIT_TEXT_MARKUP")) / price)} kredit ({rupiah(1000 * val("CREDIT_TEXT_MARKUP"))}).</p>
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          {ORDER.map((name) => {
            const d = CREDIT_DEFAULT[name];
            const row = cs.find((s) => s.name === name);
            return (
              <div key={name} className="rounded-xl border border-[#EEF0EE] bg-[#FAFBFA] p-4">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="font-semibold">{d.label}</h3>
                  <span className="text-xs text-[var(--ink-3)]">{row?.updated_at ? `diubah ${when(row.updated_at)}` : "angka usulan"}</span>
                </div>
                <p className="mt-0.5 text-xs text-[var(--ink-3)]">{d.hint}</p>
                <ActionForm action={saveCreditSetting.bind(null, name)} compact className="mt-3 flex flex-wrap items-end gap-3">
                  <label className="label min-w-0 flex-1"><span className="sr-only">{d.label}</span>
                    <div className="relative">
                      <input name="value" inputMode="decimal" defaultValue={row?.value ?? ""} placeholder={d.value} className="input pr-28 tabular-nums" />
                      <span className="pointer-events-none absolute right-3 top-1/2 mt-0.5 -translate-y-1/2 text-xs text-[var(--ink-3)]">{d.unit}</span>
                    </div>
                  </label>
                </ActionForm>
              </div>
            );
          })}
        </div>
      </section>

      {studio && (
        <section className="space-y-3">
          <h2 className="text-[22px] font-semibold">Studio Video per tenant</h2>
          <p className="text-sm text-[var(--ink-3)]">Video hemat bulan ini: 1 gambar + 1 suara per scene ({val("CREDIT_PER_IMAGE")} + {val("CREDIT_PER_VOICE")} kredit). &quot;Butuh izin&quot; berarti estimasi di atas batas per video dan menunggu owner/admin tenant.</p>
          <div className={tableWrap}>
            <table className="w-full text-sm">
              <thead><tr>
                <th className={th}>Tenant</th><th className={th}>Video bulan ini</th><th className={th}>Sedang jalan</th>
                <th className={th}>Butuh izin</th><th className={th}>Gagal</th><th className={th}>Kredit gambar</th><th className={th}>Kredit suara</th>
              </tr></thead>
              <tbody>
                {studio.filter((u) => u.videos_month || u.in_progress || u.waiting_permission || u.failed).map((u) => {
                  const t = ts.find((x) => x.id === u.tenant_id);
                  return (
                    <tr key={u.tenant_id}>
                      <th scope="row" className={`${td} font-normal`}>
                        <Link href={`/admin/tenant/${u.tenant_id}`} className="font-semibold hover:text-[var(--brand)]">{t?.name ?? "Tenant"}</Link>
                      </th>
                      <td className={`${td} tabular-nums`}>{u.videos_month} <span className="text-xs text-[var(--ink-3)]">({u.ready_month} siap)</span></td>
                      <td className={`${td} tabular-nums`}>{u.in_progress}</td>
                      <td className={`${td} tabular-nums ${u.waiting_permission ? "text-amber-700" : ""}`}>{u.waiting_permission}</td>
                      <td className={`${td} tabular-nums ${u.failed ? "text-red-700" : ""}`}>{u.failed}</td>
                      <td className={`${td} tabular-nums`}>{credits(u.credits_image)}</td>
                      <td className={`${td} tabular-nums`}>{credits(u.credits_voice)}</td>
                    </tr>
                  );
                })}
                {!studio.some((u) => u.videos_month || u.in_progress || u.waiting_permission || u.failed) && (
                  <tr><td colSpan={7} className={`${td} text-[var(--ink-3)]`}>Belum ada video Studio bulan ini.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-[22px] font-semibold">Jatah kredit per tenant</h2>
        <p className="text-sm text-[var(--ink-3)]">Jatah bulanan yang tenant lihat di dashboard mereka. Saat pemakaian lewat 80%, peringatan muncul di Ringkasan. Pemotongan otomatis saat jatah habis menyusul bersama penagihan.</p>
        <div className={tableWrap}>
          <table className="w-full text-sm">
            <thead><tr>
              <th className={th}>Tenant</th><th className={th}>Terpakai</th><th className={th}>Rincian</th>
              <th className={th}>Nilai / biaya</th><th className={`${th} w-[260px]`}>Jatah per bulan</th>
            </tr></thead>
            <tbody>
              {ts.map((t) => {
                const c = cr.find((x) => x.tenant_id === t.id);
                const used = Number(c?.credits_month ?? 0);
                return (
                  <tr key={t.id}>
                    <th scope="row" className={`${td} font-normal`}>
                      <Link href={`/admin/tenant/${t.id}`} className="font-semibold hover:text-[var(--brand)]">{t.name}</Link>
                      <div className="text-xs text-[var(--ink-3)]">{t.slug}</div>
                    </th>
                    <td className={`${td} min-w-[140px]`}>
                      <div className="tabular-nums">{credits(used)}{c?.quota ? <span className="text-[var(--ink-3)]"> / {credits(c.quota)}</span> : null}</div>
                      <Progress value={used} max={c?.quota ?? null} className="mt-1.5" />
                    </td>
                    <td className={`${td} text-xs leading-relaxed text-[var(--ink-3)]`}>
                      Teks {credits(c?.credits_text)} · Riset {credits(c?.credits_research)}<br />Gambar {credits(c?.credits_image)} · Video {credits(c?.credits_video)}
                    </td>
                    <td className={`${td} tabular-nums`}>{rupiah(c?.value_idr_month)}<div className="text-xs text-[var(--ink-3)]">biaya {rupiah(c?.cost_idr_month)}</div></td>
                    <td className={td}>
                      <ActionForm action={saveCreditQuota.bind(null, t.id)} compact submit="Simpan" className="flex items-end gap-2">
                        <input name="quota" inputMode="numeric" defaultValue={c?.quota ?? ""} placeholder={t.slug === "fight-for-it" ? "usulan 3000" : "mis. 3000"} aria-label={`Jatah kredit ${t.name}`} className="input mt-0 w-28 tabular-nums" />
                      </ActionForm>
                    </td>
                  </tr>
                );
              })}
              {!ts.length && <tr><td colSpan={5} className={`${td} text-[var(--ink-3)]`}>Belum ada tenant.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
