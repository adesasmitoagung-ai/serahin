import Link from "next/link";
import { rupiah } from "@/lib/admin/auth";
import { keySource, type ProviderKey } from "@/lib/secrets";

export type TenantRow = {
  id: string; name: string; slug: string; created_at: string; members: number; employees_active: number;
  runs_30d: number; cost_idr_30d: number; cost_idr_month: number; cost_idr_total: number; last_run_at: string | null;
};
export type KeyRow = {
  name: ProviderKey; label: string; purpose: string; configured: boolean; hint: string | null; updated_at: string | null;
  last_test_at: string | null; last_test_ok: boolean | null; last_error: string | null;
};
export type CostRow = { provider: string; runs_month: number; failed_month: number; cost_idr_month: number; cost_idr_30d: number };
export type HealthRow = { tenant_id: string; tenant_name: string; failed_7d: number; stuck: number; last_error: string | null };

/** Providers as the owner console lists them, with the key(s) each one needs. */
export const PROVIDERS: { id: string; label: string; use: string; keys: ProviderKey[] }[] = [
  { id: "apimart", label: "APIMart", use: "Naskah, QC, gambar, video, embedding", keys: ["APIMART_API_KEY"] },
  { id: "sumopod", label: "SumoPod", use: "Cadangan otomatis", keys: ["SUMOPOD_API_KEY"] },
  { id: "openrouter", label: "OpenRouter", use: "Opsi ketiga", keys: ["OPENROUTER_API_KEY"] },
  { id: "heygen", label: "HeyGen", use: "Video AI Twin", keys: ["HEYGEN_API_KEY"] },
  { id: "apify", label: "Apify", use: "Riset konten viral TikTok dan Instagram", keys: ["APIFY_TOKEN"] },
  { id: "youtube", label: "YouTube Data API", use: "Riset Shorts", keys: ["YOUTUBE_API_KEY"] },
  { id: "supabase", label: "Supabase Storage", use: "Simpan gambar dan video permanen", keys: ["SUPABASE_SECRET_KEY"] },
];

export function keyStatus(keys: KeyRow[], names: ProviderKey[]): { text: string; tone: "ok" | "warn" | "bad" } {
  const rows = names.map((n) => keys.find((k) => k.name === n));
  if (rows.some((k) => k?.configured && k.last_test_ok === false)) return { text: "Tes gagal", tone: "bad" };
  const src = rows.map((k, i) => keySource(names[i], !!k?.configured));
  if (src.includes("kosong")) return { text: "Kunci belum diisi", tone: "warn" };
  if (src.includes("env")) return { text: "Aktif (dari env Vercel)", tone: "ok" };
  return { text: "Aktif", tone: "ok" };
}

const TONE = { ok: "text-[#0F766E]", warn: "text-[#B45309]", bad: "text-red-700" };
export const toneClass = (t: keyof typeof TONE) => TONE[t];

export function Stat({ label, value, note, tone }: { label: string; value: string; note?: string; tone?: keyof typeof TONE }) {
  return (
    <div className="card">
      <p className="text-[13px] text-[var(--ink-3)]">{label}</p>
      <p className={`mt-1.5 text-[28px] font-semibold leading-tight ${tone ? TONE[tone] : ""}`}>{value}</p>
      {note && <p className="mt-1 text-xs text-[var(--ink-3)]">{note}</p>}
    </div>
  );
}

export function Section({ title, aside, children }: { title: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[22px] font-semibold">{title}</h2>
        {aside && <span className="text-[13px] text-[var(--ink-3)]">{aside}</span>}
      </div>
      {children}
    </section>
  );
}

function tenantStatus(t: TenantRow): { text: string; cls: string } {
  if (!t.last_run_at) return { text: "Setup", cls: "bg-[#FEF3C7] text-[#92400E]" };
  if (Number(t.runs_30d) > 0) return { text: "Aktif", cls: "bg-[#E6F2F0] text-[#115E59]" };
  return { text: "Diam", cls: "bg-[#EEF0EE] text-[#55605B]" };
}

const TH = "px-3.5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-[var(--ink-3)] bg-[#FAFBFA]";
export const tableWrap = "overflow-x-auto rounded-xl border border-[var(--brand-line)] bg-white";
export const th = TH;
export const td = "px-3.5 py-3 border-t border-[#EEF0EE] align-middle";

export function TenantTable({ rows }: { rows: TenantRow[] }) {
  return (
    <div className={tableWrap}>
      <table className="w-full text-sm">
        <thead><tr>
          <th className={TH}>Tenant</th><th className={TH}>Karyawan AI aktif</th><th className={TH}>Tagihan / bln</th>
          <th className={TH}>Biaya AI / bln</th><th className={TH}>Margin</th><th className={TH}>Pemakaian</th><th className={TH}>Status</th>
        </tr></thead>
        <tbody>
          {rows.map((t) => {
            const s = tenantStatus(t);
            return (
              <tr key={t.id} className="hover:bg-[#FAFBFA]">
                <th scope="row" className={`${td} font-normal`}>
                  <Link href={`/admin/tenant/${t.id}`} className="font-semibold text-[var(--brand)] hover:underline">{t.name}</Link>
                  <div className="text-xs text-[var(--ink-3)]">{t.slug} · {t.members} anggota tim</div>
                </th>
                <td className={td}>{t.employees_active}</td>
                <td className={`${td} text-[var(--ink-3)]`}>tahap 2</td>
                <td className={td}>{rupiah(t.cost_idr_month)}</td>
                <td className={`${td} text-[var(--ink-3)]`}>tahap 2</td>
                <td className={td}>{t.runs_30d} kerja / 30 hari</td>
                <td className={td}><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${s.cls}`}>{s.text}</span></td>
              </tr>
            );
          })}
          {!rows.length && <tr><td colSpan={7} className={`${td} text-[var(--ink-3)]`}>Belum ada tenant. <Link href="/admin/tenant/baru" className="text-[var(--brand)] underline">Onboard tenant pertama</Link>.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}

export function ProviderTable({ keys, costs }: { keys: KeyRow[]; costs: CostRow[] }) {
  const other = costs.filter((c) => !PROVIDERS.some((p) => p.id === c.provider));
  return (
    <div className={tableWrap}>
      <table className="w-full text-sm">
        <thead><tr>
          <th className={TH}>Provider</th><th className={TH}>Dipakai untuk</th><th className={TH}>Biaya bulan ini</th><th className={TH}>Status</th>
        </tr></thead>
        <tbody>
          {PROVIDERS.map((p) => {
            const c = costs.find((x) => x.provider === p.id);
            const s = keyStatus(keys, p.keys);
            return (
              <tr key={p.id}>
                <th scope="row" className={`${td} font-semibold`}>{p.label}</th>
                <td className={td}>{p.use}</td>
                <td className={td}>{rupiah(c?.cost_idr_month)}{c?.runs_month ? <span className="text-xs text-[var(--ink-3)]"> · {c.runs_month} kerja</span> : null}</td>
                <td className={`${td} ${toneClass(s.tone)}`}>{s.text}</td>
              </tr>
            );
          })}
          {other.map((c) => (
            <tr key={c.provider}>
              <th scope="row" className={`${td} font-semibold`}>{c.provider}</th>
              <td className={`${td} text-[var(--ink-3)]`}>tercatat di log</td>
              <td className={td}>{rupiah(c.cost_idr_month)}</td>
              <td className={td}></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
