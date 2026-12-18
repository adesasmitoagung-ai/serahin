import Link from "next/link";
import { UserPlus } from "lucide-react";
import { loadWorkspace } from "@/lib/workspace/context";
import { canMakeVideo, featureFor, featureVisible, tenantMenu } from "@/lib/workspace/features";
import { themeVars } from "@/lib/theme";
import { WorkspaceShell, buildNav, type Badges } from "@/components/workspace-shell";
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
  const badges: Badges = { pertanyaan: open, persetujuan: pending ?? 0, lead_panas: hot ?? 0 };
  // Menu hanya memuat fitur milik karyawan AI yang aktif, yang dinyalakan di Pusat Kendali (katalog fitur),
  // dan fitur yang butuh data tenant (mis. tanggal launch) hanya bila datanya ada. "Segera" tampil tanpa tautan.
  const menu = tenantMenu(active, features, { launchDate: branding.launch_date });
  const { groups, tabs } = buildNav(menu, badges, canMakeVideo(active, features));
  const people = roster.flatMap((g) => g.people);
  const recruit = hireLink("karyawan AI baru", tenant.name);
  const team = (
    <>
      <TeamSidebar groups={roster} base={featureVisible(featureFor("tim")!, active, features) ? `/t/${slug}` : undefined} />
      {recruit
        ? <a href={recruit} target="_blank" rel="noopener noreferrer" className="mt-3 flex items-center gap-2 px-3 text-sm font-semibold text-[var(--brand)] hover:underline"><UserPlus aria-hidden className="h-4 w-4" />Rekrut karyawan AI</a>
        : <Link href={`/t/${slug}/tim`} className="mt-3 flex items-center gap-2 px-3 text-sm font-semibold text-[var(--brand)] hover:underline"><UserPlus aria-hidden className="h-4 w-4" />Rekrut karyawan AI</Link>}
    </>
  );
  return (
    <WorkspaceShell
      base={`/t/${slug}`}
      name={tenant.name}
      roleLabel={role === "owner" ? "Pemilik" : role === "approver" ? "Approver" : role === "admin" ? "Admin" : "Editor"}
      photo={branding.author_photo_url}
      credit={{ used: credit.used, quota: credit.quota || null }}
      groups={groups}
      tabs={tabs}
      teamSummary={{ count: people.length, waiting: people.filter((p) => p.status === "you").length, faces: people.map((p) => ({ name: p.name, color: p.color })) }}
      team={team}
      style={themeVars(branding) as React.CSSProperties}
    >
      {children}
    </WorkspaceShell>
  );
}
