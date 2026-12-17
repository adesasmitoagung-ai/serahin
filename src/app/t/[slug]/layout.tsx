import Link from "next/link";
import { Sparkles, UserPlus } from "lucide-react";
import { loadWorkspace } from "@/lib/workspace/context";
import { GROUP_LABEL, canMakeVideo, featureFor, featureVisible, tenantMenu, type Feature } from "@/lib/workspace/features";
import { themeVars } from "@/lib/theme";
import { NavLinks, type NavItem } from "@/components/nav-links";
import { getPlaybook, intakeStats } from "@/lib/playbooks";
import { rosterFacts, teamRoster } from "@/lib/workspace/roster";
import { vocabOf } from "@/lib/workspace/vocab";
import { TeamSidebar } from "@/components/team-sidebar";
import { creditStatus, hireLink } from "@/lib/workforce/tenant-capabilities";

export default async function TenantLayout({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { supabase, tenant, role, branding, active, features } = await loadWorkspace(slug, "klien");
  const [{ data: ans }, { count: pending }, { count: hot }, facts, credit] = await Promise.all([
    supabase.from("intake_answers").select("question_key, answer").eq("tenant_id", tenant.id),
    supabase.from("content_items").select("id", { count: "exact", head: true }).eq("tenant_id", tenant.id).eq("status", "pending_approval"),
    supabase.from("contacts").select("id", { count: "exact", head: true }).eq("tenant_id", tenant.id).eq("segment", "lead").eq("stage", "hot"),
    rosterFacts(supabase, tenant.id),
    creditStatus(supabase, tenant.id),
  ]);
  const roster = teamRoster(active, facts, vocabOf(branding));
  const open = intakeStats(getPlaybook(), Object.fromEntries((ans ?? []).map((r) => [r.question_key, r.answer]))).openCritical.length;
  const badges: Record<NonNullable<Feature["badge"]>, number> = { pertanyaan: open, persetujuan: pending ?? 0, lead_panas: hot ?? 0 };
  // Menu hanya memuat fitur milik karyawan AI yang aktif, yang dinyalakan di Pusat Kendali (katalog fitur),
  // dan fitur yang butuh data tenant (mis. tanggal launch) hanya bila datanya ada. "Segera" tampil tanpa tautan.
  const item = (f: Feature, state: string): NavItem => ({ path: f.path, label: f.label, icon: f.key, also: f.also, badge: f.badge ? badges[f.badge] : undefined, soon: state === "soon" });
  const groups = tenantMenu(active, features, { launchDate: branding.launch_date })
    .map((x) => ({ g: x.group, items: x.items.map((i) => item(i.feature, i.state)) }));
  const videoButton = canMakeVideo(active, features);
  const photo = branding.author_photo_url;
  const fmt = (n: number) => Math.round(n).toLocaleString("id-ID");
  const pct = credit.quota ? Math.min(100, Math.round((credit.used / credit.quota) * 100)) : 0;
  const recruit = hireLink("karyawan AI baru", tenant.name);
  const [today, rest] = [groups.filter((x) => x.g === "hari_ini"), groups.filter((x) => x.g !== "hari_ini")];
  const section = ({ g, items }: (typeof groups)[number]) => (
    <div key={g} className="mt-4">
      <div className="px-3 text-xs font-semibold text-[var(--ink-3)]">{GROUP_LABEL[g]}</div>
      {/* Pintu Buat konten ada di divisi Konten & Produksi, paling atas. */}
      {g === "konten" && videoButton && (
        <Link href={`/t/${slug}/produksi/buat`} className="btn mx-1 mt-2 w-[calc(100%-0.5rem)] !py-2 text-sm"><Sparkles aria-hidden className="h-4 w-4" />Buat konten</Link>
      )}
      <NavLinks base={`/t/${slug}`} items={items} compact />
    </div>
  );
  return (
    <div data-theme-root className="min-h-screen bg-[var(--ground)] md:flex" style={themeVars(branding) as React.CSSProperties}>
      <aside className="print:hidden border-b border-[var(--brand-line)] bg-white/80 p-4 md:sticky md:top-0 md:h-screen md:w-64 md:overflow-y-auto md:shrink-0 md:border-b-0 md:border-r">
        <Link href="/" className="text-xs text-[var(--ink-3)] hover:text-[var(--brand)]">← semua workspace</Link>
        <div className="mt-3 flex items-center gap-3">
          {photo
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={photo} alt="" className="h-11 w-11 rounded-full border-2 border-[var(--brand)] object-cover" />
            : <span className="grid h-11 w-11 place-items-center rounded-full bg-[var(--brand)] font-semibold text-white">{tenant.name[0]}</span>}
          <div className="min-w-0">
            <div className="truncate font-semibold text-[var(--ink)]">{tenant.name}</div>
            <div className="text-xs text-[var(--ink-3)]">{role === "owner" ? "Pemilik" : role === "approver" ? "Approver" : role === "admin" ? "Admin" : "Editor"}</div>
          </div>
        </div>
        {/* Sesuai draft yang disepakati: saldo kredit di atas tombol Buat video. Hanya kredit, tidak pernah rupiah. */}
        <div className="mt-4 rounded-xl border border-[var(--brand-line)] bg-[var(--brand-soft)]/40 px-3 py-2.5">
          <div className="flex justify-between text-xs text-[var(--ink-2)]">
            <span>Kredit bulan ini</span>
            <b className="tabular-nums text-[var(--ink)]">{credit.quota ? `${fmt(credit.used)} / ${fmt(credit.quota)}` : fmt(credit.used)}</b>
          </div>
          {credit.quota
            ? <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[var(--brand-line)]"><div className="h-full bg-[var(--brand)]" style={{ width: `${pct}%` }} /></div>
            : null}
          <div className="mt-1 text-xs text-[var(--ink-3)]">
            {credit.quota ? `Sisa ${fmt(Math.max(0, credit.quota - credit.used))} kredit` : "Jatah kredit belum diatur tim serahin"}
          </div>
        </div>
        {/* HP: tombol Buat konten di atas menu geser. Desktop: di dalam grup Konten & Produksi. */}
        {videoButton && (
          <Link href={`/t/${slug}/produksi/buat`} className="btn mt-3 w-full md:hidden"><Sparkles aria-hidden className="h-4 w-4" />Buat konten</Link>
        )}
        {/* HP: satu baris geser berisi semua menu. Desktop: dikelompokkan dengan judul. */}
        <div className="md:hidden"><NavLinks base={`/t/${slug}`} items={groups.flatMap((x) => x.items)} /></div>
        {/* Urutan: menu kerja (Hari ini, konten, bisnis) lalu Tim AI terlipat di bawah. */}
        <div className="hidden md:block">
          {today.map(section)}
          {rest.map(section)}
          {/* Tim AI di bawah menu kerja, terlipat: menu utama mudah dibaca, tim dibuka bila perlu. */}
          <details className="group mt-5 border-t border-[var(--brand-line)] pt-3">
            <summary className="flex cursor-pointer list-none items-center justify-between rounded-lg px-3 py-2 text-xs font-semibold text-[var(--ink-3)] hover:bg-[var(--brand-soft)] [&::-webkit-details-marker]:hidden">
              Tim karyawan AI Anda
              <span aria-hidden className="transition-transform group-open:rotate-180">▾</span>
            </summary>
            <div className="mt-2">
            <TeamSidebar groups={roster} base={featureVisible(featureFor("tim")!, active, features) ? `/t/${slug}` : undefined} />
            {recruit
              ? <a href={recruit} target="_blank" rel="noopener noreferrer" className="mt-3 flex items-center gap-2 px-3 text-sm font-semibold text-[var(--brand)] hover:underline"><UserPlus aria-hidden className="h-4 w-4" />Rekrut karyawan AI</a>
              : <Link href={`/t/${slug}/tim`} className="mt-3 flex items-center gap-2 px-3 text-sm font-semibold text-[var(--brand)] hover:underline"><UserPlus aria-hidden className="h-4 w-4" />Rekrut karyawan AI</Link>}
            </div>
          </details>
        </div>
        <div className="mt-6 hidden text-xs text-[var(--ink-3)] md:block">Didukung <b className="text-[var(--brand)]">serahin.ai</b></div>
      </aside>
      <main className="min-w-0 flex-1 space-y-6 p-4 md:p-8 print:p-0">{children}</main>
    </div>
  );
}
