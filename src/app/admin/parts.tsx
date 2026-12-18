import Link from "next/link";
import { credits, rupiah } from "@/lib/admin/auth";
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
export type CreditRow = {
  tenant_id: string; quota: number | null; credits_month: number; credits_text: number; credits_research: number;
  credits_image: number; credits_video: number; cost_idr_month: number; value_idr_month: number;
};
export type StudioUsage = {
  tenant_id: string; videos_month: number; ready_month: number; in_progress: number; waiting_permission: number;
  failed: number; credits_voice: number; credits_image: number;
};
export type EmployeeUsage = { employee_id: string; hired: number; trial: number; runs_30d: number; failed_30d: number; cost_idr_30d: number; credits_30d: number };
export type HealthRow = { tenant_id: string; tenant_name: string; failed_7d: number; stuck: number; last_error: string | null };

/** Providers as the owner console lists them, with the key(s) each one needs. */
export const PROVIDERS: { id: string; label: string; use: string; keys: ProviderKey[] }[] = [
  { id: "apimart", label: "APIMart", use: "AI teks utama (riset, naskah, QC, kit), gambar, video, embedding, analisa video", keys: ["APIMART_API_KEY"] },
  { id: "sumopod", label: "SumoPod", use: "AI teks cadangan (bila dipasang di rute cadangan)", keys: ["SUMOPOD_API_KEY"] },
  { id: "openrouter", label: "OpenRouter", use: "AI teks cadangan opsi ketiga", keys: ["OPENROUTER_API_KEY"] },
  { id: "heygen", label: "HeyGen", use: "Video AI Twin", keys: ["HEYGEN_API_KEY"] },
  { id: "snapgen", label: "SnapGen", use: "Video AI opsional dari snapgen.ai (Grok 1.5 Lite, Seedance opsional) per tenant", keys: ["SNAPGEN_API_KEY"] },
  { id: "apify", label: "Apify", use: "Riset konten viral TikTok dan Instagram", keys: ["APIFY_TOKEN"] },
  { id: "youtube", label: "YouTube Data API", use: "Riset Shorts", keys: ["YOUTUBE_API_KEY"] },
  { id: "supabase", label: "Supabase Storage", use: "Simpan gambar dan video permanen", keys: ["SUPABASE_SECRET_KEY"] },
  { id: "google-tts", label: "Google Text-to-Speech", use: "Suara narator video Studio (Chirp 3: HD)", keys: ["GOOGLE_TTS_API_KEY"] },
  { id: "gemini", label: "Gemini (AI Studio)", use: "AI teks cadangan bila APIMart gagal; suara narator cadangan", keys: ["GEMINI_API_KEY"] },
  { id: "qwen", label: "Qwen (Alibaba Cloud)", use: "Suara Qwen (pesan suara lead, narator Studio) dan AI teks Qwen bila rute qwen:… dipasang", keys: ["QWEN_API_KEY"] },
  { id: "instagram", label: "Instagram (Instagram Login)", use: "Hubungkan akun Instagram tenant dan posting otomatis dari Kanal & Publikasi", keys: ["INSTAGRAM_APP_ID", "INSTAGRAM_APP_SECRET"] },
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

export function Stat({ label, value, note, tone, children }: { label: string; value: string; note?: string; tone?: keyof typeof TONE; children?: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-[var(--brand-line)] bg-white p-5 shadow-[0_1px_2px_rgba(16,40,32,.04)]">
      <p className="text-[12.5px] font-medium text-[var(--ink-3)]">{label}</p>
      <p className={`mt-2 text-[28px] font-semibold leading-none tracking-tight tabular-nums ${tone ? TONE[tone] : ""}`}>{value}</p>
      {children}
      {note && <p className="mt-2 text-xs leading-snug text-[var(--ink-3)]">{note}</p>}
    </div>
  );
}

export function PageHeader({ eyebrow, title, intro, action }: { eyebrow?: string; title: string; intro?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-3xl">
        {eyebrow && <p className="text-[12.5px] font-medium text-[var(--ink-3)]">{eyebrow}</p>}
        <h1 className="mt-1 text-[30px] font-semibold leading-tight tracking-tight md:text-[34px]">{title}</h1>
        {intro && <p className="mt-1.5 text-sm leading-relaxed text-[var(--ink-3)]">{intro}</p>}
      </div>
      {action}
    </header>
  );
}

export function Progress({ value, max, className = "" }: { value: number; max: number | null; className?: string }) {
  if (!max) return null;
  const pct = Math.min(100, Math.round((value / max) * 100));
  const color = pct >= 90 ? "bg-red-600" : pct >= 75 ? "bg-[#D97706]" : "bg-[var(--brand)]";
  return (
    <div className={`h-1.5 w-full overflow-hidden rounded-full bg-[#EEF0EE] ${className}`} role="meter" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

const PILL = {
  teal: "bg-[#E6F2F0] text-[#115E59]", amber: "bg-[#FEF3C7] text-[#92400E]", gray: "bg-[#EEF0EE] text-[#55605B]",
  red: "bg-red-50 text-red-700", blue: "bg-[#E7F0FB] text-[#1D4E89]", violet: "bg-[#F1EBFB] text-[#5B33A6]",
};
export function Pill({ tone = "gray", children }: { tone?: keyof typeof PILL; children: React.ReactNode }) {
  return <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${PILL[tone]}`}>{children}</span>;
}

export const ErrorNote = ({ error }: { error?: { message: string } | null }) =>
  error ? <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error.message}</p> : null;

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

export function TenantTable({ rows, creditRows = [], studio }: { rows: TenantRow[]; creditRows?: CreditRow[]; studio?: StudioUsage[] }) {
  return (
    <div className={tableWrap}>
      <table className="w-full text-sm">
        <thead><tr>
          <th className={TH}>Tenant</th><th className={TH}>Karyawan AI</th><th className={TH}>Kredit bulan ini</th>
          <th className={TH}>Biaya AI / bln</th><th className={TH}>Margin est.</th><th className={TH}>Kerja 30 hari</th>
          {studio && <th className={TH}>Video Studio / bln</th>}<th className={TH}>Status</th>
        </tr></thead>
        <tbody>
          {rows.map((t) => {
            const s = tenantStatus(t);
            const c = creditRows.find((x) => x.tenant_id === t.id);
            const used = Number(c?.credits_month ?? 0);
            const margin = Number(c?.value_idr_month ?? 0) - Number(t.cost_idr_month);
            return (
              <tr key={t.id} className="hover:bg-[#FAFBFA]">
                <th scope="row" className={`${td} font-normal`}>
                  <Link href={`/admin/tenant/${t.id}`} className="font-semibold text-[var(--ink)] hover:text-[var(--brand)]">{t.name}</Link>
                  <div className="text-xs text-[var(--ink-3)]">{t.slug} · {t.members} anggota tim</div>
                </th>
                <td className={td}>{t.employees_active}</td>
                <td className={`${td} min-w-[150px]`}>
                  <div className="tabular-nums">{credits(used)}{c?.quota ? <span className="text-[var(--ink-3)]"> / {credits(c.quota)}</span> : <span className="text-xs text-[var(--ink-3)]"> · jatah belum diatur</span>}</div>
                  <Progress value={used} max={c?.quota ?? null} className="mt-1.5" />
                </td>
                <td className={`${td} tabular-nums`}>{rupiah(t.cost_idr_month)}</td>
                <td className={`${td} tabular-nums ${margin < 0 ? "text-red-700" : "text-[#0F766E]"}`}>{c ? rupiah(margin) : "-"}</td>
                <td className={`${td} tabular-nums`}>{t.runs_30d}</td>
                {studio && <td className={`${td} tabular-nums`}><StudioCell u={studio.find((x) => x.tenant_id === t.id)} /></td>}
                <td className={td}><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${s.cls}`}>{s.text}</span></td>
              </tr>
            );
          })}
          {!rows.length && <tr><td colSpan={studio ? 8 : 7} className={`${td} text-[var(--ink-3)]`}>Belum ada tenant. <Link href="/admin/tenant/baru" className="text-[var(--brand)] underline">Onboard tenant pertama</Link>.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}

/** Ringkas: video Studio bulan ini (siap), plus yang menunggu izin biaya atau gagal. */
export function StudioCell({ u }: { u?: StudioUsage }) {
  if (!u || (!u.videos_month && !u.in_progress && !u.waiting_permission)) return <span className="text-[var(--ink-3)]">-</span>;
  return (
    <div>
      <span className="font-semibold">{u.videos_month}</span> <span className="text-xs text-[var(--ink-3)]">({u.ready_month} siap)</span>
      {(u.waiting_permission > 0 || u.failed > 0) && (
        <div className="text-xs">
          {u.waiting_permission > 0 && <span className="text-amber-700">{u.waiting_permission} butuh izin</span>}
          {u.waiting_permission > 0 && u.failed > 0 && " · "}
          {u.failed > 0 && <span className="text-red-700">{u.failed} gagal</span>}
        </div>
      )}
    </div>
  );
}

export function ProviderTable({ keys, costs }: { keys: KeyRow[]; costs: CostRow[] }) {
  const other = costs.filter((c) => !PROVIDERS.some((p) => p.id === c.provider));
  return (
    <div className={tableWrap}>
      <table className="w-full text-sm">
        <thead><tr>
          <th className={TH}>Provider</th><th className={TH}>Dipakai untuk</th><th className={TH}>Biaya bulan ini</th><th className={TH}>Status</th><th className={TH}><span className="sr-only">Kunci</span></th>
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
                <td className={`${td} text-right`}>
                  <Link href={`/admin/integrasi#${p.keys[0]}`} prefetch={false}
                    className="inline-block whitespace-nowrap rounded-lg border border-[var(--brand-line)] px-2.5 py-1 text-xs font-semibold text-[var(--brand)] hover:bg-[var(--brand-soft)]">
                    {s.tone === "warn" ? "Isi kunci" : "Ganti kunci"}
                  </Link>
                </td>
              </tr>
            );
          })}
          {other.map((c) => (
            <tr key={c.provider}>
              <th scope="row" className={`${td} font-semibold`}>{c.provider}</th>
              <td className={`${td} text-[var(--ink-3)]`}>tercatat di log</td>
              <td className={td}>{rupiah(c.cost_idr_month)}</td>
              <td className={td}></td>
              <td className={td}></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
