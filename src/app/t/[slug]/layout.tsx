import Link from "next/link";
import { loadWorkspace } from "@/lib/workspace/context";
import { GROUP_LABEL, canMakeVideo, featureFor, featureVisible, tenantMenu, type Feature } from "@/lib/workspace/features";
import { themeVars } from "@/lib/theme";
import { NavLinks, type NavItem } from "@/components/nav-links";
import { getPlaybook, intakeStats } from "@/lib/playbooks";
import { rosterFacts, teamRoster } from "@/lib/workspace/roster";
import { vocabOf } from "@/lib/workspace/vocab";
import { TeamSidebar } from "@/components/team-sidebar";

export default async function TenantLayout({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { supabase, tenant, role, branding, active, features } = await loadWorkspace(slug, "klien");
  const [{ data: ans }, { count: pending }, { count: hot }, facts] = await Promise.all([
    supabase.from("intake_answers").select("question_key, answer").eq("tenant_id", tenant.id),
    supabase.from("content_items").select("id", { count: "exact", head: true }).eq("tenant_id", tenant.id).eq("status", "pending_approval"),
    supabase.from("contacts").select("id", { count: "exact", head: true }).eq("tenant_id", tenant.id).eq("segment", "lead").eq("stage", "hot"),
    rosterFacts(supabase, tenant.id),
  ]);
  const roster = teamRoster(active, facts, vocabOf(branding));
  const open = intakeStats(getPlaybook(), Object.fromEntries((ans ?? []).map((r) => [r.question_key, r.answer]))).openCritical.length;
  const badges: Record<NonNullable<Feature["badge"]>, number> = { pertanyaan: open, persetujuan: pending ?? 0, lead_panas: hot ?? 0 };
  // Menu hanya memuat fitur milik karyawan AI yang aktif, yang dinyalakan di Pusat Kendali (katalog fitur),
  // dan fitur yang butuh data tenant (mis. tanggal launch) hanya bila datanya ada. "Segera" tampil tanpa tautan.
  const item = (f: Feature, state: string): NavItem => ({ path: f.path, label: f.label, also: f.also, badge: f.badge ? badges[f.badge] : undefined, soon: state === "soon" });
  const groups = tenantMenu(active, features, { launchDate: branding.launch_date })
    .map((x) => ({ g: x.group, items: x.items.map((i) => item(i.feature, i.state)) }));
  const videoButton = canMakeVideo(active, features);
  const photo = branding.author_photo_url;
  return (
    <div data-theme-root className="min-h-screen bg-[var(--ground)] md:flex" style={themeVars(branding) as React.CSSProperties}>
      <aside className="print:hidden border-b border-[var(--brand-line)] bg-white/80 p-4 md:sticky md:top-0 md:h-screen md:w-60 md:overflow-y-auto md:shrink-0 md:border-b-0 md:border-r">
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
        {videoButton && (
          <Link href={`/t/${slug}/produksi/buat`} className="btn mt-4 block w-full text-center">+ Buat video</Link>
        )}
        {/* HP: satu baris geser berisi semua menu. Desktop: dikelompokkan dengan judul. */}
        <div className="md:hidden"><NavLinks base={`/t/${slug}`} items={groups.flatMap((x) => x.items)} /></div>
        <div className="hidden md:block">
          {groups.map(({ g, items }) => (
            <div key={g} className="mt-4">
              <div className="px-3 text-[11px] font-semibold uppercase tracking-wide text-[var(--ink-3)]">{GROUP_LABEL[g]}</div>
              <NavLinks base={`/t/${slug}`} items={items} compact />
            </div>
          ))}
        </div>
        {/* Tim AI per divisi beserta status kerjanya (dari job & konten nyata). */}
        <div className="mt-6 hidden border-t border-[var(--brand-line)] pt-4 md:block"><TeamSidebar groups={roster} base={featureVisible(featureFor("tim")!, active, features) ? `/t/${slug}` : undefined} /></div>
        <div className="mt-6 hidden text-xs text-[var(--ink-3)] md:block">Didukung <b className="text-[var(--brand)]">serahin.ai</b></div>
      </aside>
      <main className="min-w-0 flex-1 space-y-6 p-4 md:p-8 print:p-0">{children}</main>
    </div>
  );
}
