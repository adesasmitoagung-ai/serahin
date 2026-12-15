import Link from "next/link";
import { credits, monthLabel, requireAdmin, rupiah, when } from "@/lib/admin/auth";
import { keySource } from "@/lib/secrets";
import { employee } from "@/lib/workforce/catalog";
import { Avatar } from "./nav";
import {
  ErrorNote, PageHeader, Pill, ProviderTable, Section, Stat, TenantTable,
  type CostRow, type CreditRow, type EmployeeUsage, type HealthRow, type KeyRow, type StudioUsage, type TenantRow,
} from "./parts";
import { REQUEST_STATUS, type RequestRow } from "./permintaan/shared";

type Alert = { tone: "warn" | "bad" | "ok"; title: string; body: string; href?: string };
const DOT = { warn: "bg-[#D97706]", bad: "bg-red-600", ok: "bg-[#0F766E]" };

export default async function Ringkasan() {
  const { supabase } = await requireAdmin();
  const [t, k, c, h, cr, eu, rq, su] = await Promise.all([
    supabase.rpc("admin_tenants"), supabase.rpc("admin_provider_keys"),
    supabase.rpc("admin_provider_costs"), supabase.rpc("admin_health"),
    supabase.rpc("admin_tenant_credits"), supabase.rpc("admin_employee_usage"),
    supabase.from("change_requests").select("id, title, area, kind, status, created_at").order("created_at", { ascending: false }).limit(4),
    supabase.rpc("admin_studio_usage"),
  ]);
  const error = t.error ?? k.error ?? c.error ?? h.error ?? cr.error ?? eu.error;
  const tenants = (t.data ?? []) as TenantRow[];
  const keys = (k.data ?? []) as KeyRow[];
  const costs = (c.data ?? []) as CostRow[];
  const health = (h.data ?? []) as HealthRow[];
  const creditRows = (cr.data ?? []) as CreditRow[];
  const usage = ((eu.data ?? []) as EmployeeUsage[]).filter((e) => e.runs_30d > 0).sort((a, b) => b.runs_30d - a.runs_30d).slice(0, 5);
  // Pemakaian Studio: kolom tampil begitu fungsi databasenya ada (migrasi 026).
  const studio = su.error ? undefined : ((su.data ?? []) as StudioUsage[]);
  const requests = (rq.data ?? []) as Pick<RequestRow, "id" | "title" | "area" | "kind" | "status" | "created_at">[];

  const cost = tenants.reduce((n, x) => n + Number(x.cost_idr_month), 0);
  const used = creditRows.reduce((n, x) => n + Number(x.credits_month), 0);
  const value = creditRows.reduce((n, x) => n + Number(x.value_idr_month), 0);
  const margin = value - cost;
  const active = tenants.filter((x) => Number(x.runs_30d) > 0);

  const alerts: Alert[] = [];
  // SnapGen is an optional video engine: an empty key is not a problem until a tenant is switched to it.
  // Suara narator punya dua kunci (Google TTS utama, Gemini cadangan): dinilai bersama di bawah, bukan satu per satu.
  const VOICE_KEYS = ["GOOGLE_TTS_API_KEY", "GEMINI_API_KEY"];
  const empty = keys.filter((x) => x.name !== "SNAPGEN_API_KEY" && !VOICE_KEYS.includes(x.name) && keySource(x.name, x.configured) === "kosong");
  if (empty.length) alerts.push({ tone: "warn", title: `${empty.length} kunci integrasi belum diisi`, body: empty.map((x) => x.label).join(", "), href: "/admin/integrasi" });
  const has = (n: string) => { const r = keys.find((x) => x.name === n); return !!r && keySource(r.name, r.configured) !== "kosong" && r.last_test_ok !== false; };
  if (keys.some((x) => x.name === "GOOGLE_TTS_API_KEY") && !has("GOOGLE_TTS_API_KEY")) {
    alerts.push(has("GEMINI_API_KEY")
      ? { tone: "warn", title: "Suara narator Studio: mode uji coba (Gemini)", body: "Kuota gratis terbatas dan data tier gratis bisa dipakai Google. Isi key Google Text-to-Speech sebelum dipakai klien berbayar.", href: "/admin/integrasi" }
      : { tone: "bad", title: "Suara narator Studio belum aktif", body: "Video Studio yang disetujui akan tertahan. Isi key Google Text-to-Speech atau Gemini.", href: "/admin/integrasi" });
  }
  if (studio?.some((x) => x.waiting_permission > 0)) {
    const w = studio.filter((x) => x.waiting_permission > 0);
    alerts.push({ tone: "warn", title: `${w.reduce((n, x) => n + x.waiting_permission, 0)} video Studio menunggu izin biaya`,
      body: `${w.map((x) => tenants.find((tt) => tt.id === x.tenant_id)?.name ?? "Tenant").join(", ")}: estimasi kredit di atas batas per video, perlu dilepas owner/admin tenant.` });
  }
  for (const x of keys.filter((x) => x.configured && x.last_test_ok === false))
    alerts.push({ tone: "bad", title: `Tes kunci gagal: ${x.label}`, body: x.last_error ?? "Ganti kuncinya di Integrasi & API Key.", href: "/admin/integrasi" });
  for (const x of creditRows.filter((x) => x.quota && Number(x.credits_month) >= x.quota * 0.8)) {
    const name = tenants.find((tt) => tt.id === x.tenant_id)?.name ?? "Tenant";
    alerts.push({ tone: "warn", title: `${name}: kredit ${Math.round((Number(x.credits_month) / x.quota!) * 100)}% terpakai`, body: "Naikkan jatah atau tawarkan top-up.", href: `/admin/tenant/${x.tenant_id}` });
  }
  for (const x of health)
    alerts.push({
      tone: "bad", href: `/admin/tenant/${x.tenant_id}`,
      title: `${x.tenant_name}: ${[x.failed_7d ? `${x.failed_7d} kerja gagal (7 hari)` : "", x.stuck ? `${x.stuck} antrian tertahan` : ""].filter(Boolean).join(", ")}`,
      body: x.last_error ?? "Antrian belum diambil worker lebih dari 30 menit.",
    });
  const attention = alerts.length;
  if (!attention) alerts.push({ tone: "ok", title: "Semua sehat", body: "Kunci lengkap, tidak ada kerja gagal dalam 7 hari, tidak ada tenant yang hampir kehabisan kredit." });

  return (
    <>
      <PageHeader eyebrow={`${monthLabel()} · semua tenant`} title="Ringkasan bisnis"
        action={<div className="flex gap-2"><Link href="/admin/permintaan#baru" className="btn-ghost">Minta perubahan</Link><Link href="/admin/tenant/baru" className="btn">+ Onboard tenant</Link></div>} />
      <ErrorNote error={error} />

      <div className="grid gap-3.5 [grid-template-columns:repeat(auto-fit,minmax(200px,1fr))]">
        <Stat label="Tenant aktif" value={`${active.length} / ${tenants.length}`} note="Aktif = ada kerja dalam 30 hari" />
        <Stat label="Kredit terpakai bulan ini" value={credits(used)} note={`Senilai ${rupiah(value)} pada harga kredit sekarang`} />
        <Stat label="Biaya AI bulan ini" value={rupiah(cost)} note="Modal provider: teks, gambar, video, riset" />
        <Stat label="Margin kotor (estimasi)" value={rupiah(margin)} tone={margin < 0 ? "bad" : "ok"}
          note={value ? `${Math.round((margin / value) * 100)}% dari nilai kredit. Jadi angka nyata setelah tagihan aktif.` : "Muncul setelah ada kerja bulan ini"} />
        <Stat label="Perlu perhatian" value={`${attention}`} tone={attention ? "warn" : "ok"} note="Kunci, kredit, dan antrian kerja" />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Section title="Kesehatan & peringatan">
          <div className="rounded-2xl border border-[var(--brand-line)] bg-white px-5 py-1.5">
            {alerts.map((a, i) => {
              const inner = (
                <div className="flex items-start gap-3 py-3.5">
                  <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${DOT[a.tone]}`} />
                  <div className="min-w-0"><p className="text-sm font-semibold">{a.title}</p><p className="truncate text-[13px] text-[var(--ink-3)]">{a.body}</p></div>
                </div>
              );
              return <div key={i} className="border-t border-[#EEF0EE] first:border-0">{a.href ? <Link href={a.href} className="block hover:opacity-80">{inner}</Link> : inner}</div>;
            })}
          </div>
        </Section>
        <Section title="Karyawan AI tersibuk" aside={<Link href="/admin/karyawan" className="hover:underline">Semua karyawan</Link>}>
          <div className="rounded-2xl border border-[var(--brand-line)] bg-white px-5 py-1.5">
            {usage.map((u) => {
              const e = employee(u.employee_id);
              return (
                <Link key={u.employee_id} href={`/admin/karyawan/${u.employee_id}`} className="flex items-center gap-3 border-t border-[#EEF0EE] py-3 first:border-0 hover:opacity-80">
                  <Avatar name={e?.name ?? "?"} color={e?.color ?? "#55605B"} size={30} />
                  <div className="min-w-0 flex-1"><p className="text-sm font-semibold">{e?.name ?? u.employee_id}</p><p className="truncate text-xs text-[var(--ink-3)]">{e?.role ?? "Lainnya"}</p></div>
                  <div className="text-right text-xs tabular-nums"><p className="font-semibold text-[var(--ink)]">{u.runs_30d} kerja</p><p className="text-[var(--ink-3)]">{credits(u.credits_30d)} kredit</p></div>
                </Link>
              );
            })}
            {!usage.length && <p className="py-4 text-sm text-[var(--ink-3)]">Belum ada kerja dalam 30 hari.</p>}
          </div>
        </Section>
      </div>

      <Section title="Tenant" aside={<Link href="/admin/tenant" className="hover:underline">Lihat semua tenant</Link>}>
        <TenantTable rows={tenants} creditRows={creditRows} studio={studio} />
      </Section>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Section title="Integrasi & API Key" aside={<Link href="/admin/integrasi" className="hover:underline">Isi atau ganti kunci</Link>}>
          <ProviderTable keys={keys} costs={costs} />
        </Section>
        <Section title="Permintaan perubahan" aside={<Link href="/admin/permintaan" className="hover:underline">Semua permintaan</Link>}>
          <div className="rounded-2xl border border-[var(--brand-line)] bg-white px-5 py-1.5">
            {requests.map((r) => (
              <Link key={r.id} href={`/admin/permintaan#${r.id}`} className="flex items-start justify-between gap-3 border-t border-[#EEF0EE] py-3 first:border-0 hover:opacity-80">
                <div className="min-w-0"><p className="truncate text-sm font-semibold">{r.title}</p><p className="text-xs text-[var(--ink-3)]">{r.area} · {when(r.created_at)}</p></div>
                <Pill tone={REQUEST_STATUS[r.status].tone}>{REQUEST_STATUS[r.status].label}</Pill>
              </Link>
            ))}
            {!requests.length && (
              <div className="py-4 text-sm text-[var(--ink-3)]">
                Belum ada permintaan. Tulis perubahan tampilan atau fitur yang Bapak mau, lengkap dengan screenshot. <Link href="/admin/permintaan#baru" className="font-medium text-[var(--brand)] underline">Tulis permintaan</Link>
              </div>
            )}
          </div>
        </Section>
      </div>
    </>
  );
}
