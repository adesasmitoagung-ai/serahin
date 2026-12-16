import "server-only";
import type { WorkspaceCtx } from "@/lib/workspace/context";
import type { TenantCapabilityFacts } from "./capability-state";

type Supa = WorkspaceCtx["supabase"];

const APPROVED_OR_LATER = ["approved", "producing", "ready", "scheduled", "published"];

/** Data nyata tenant yang menentukan status setiap kemampuan karyawan (semua query lewat RLS user login). */
export async function loadCapabilityFacts(ctx: WorkspaceCtx): Promise<TenantCapabilityFacts> {
  const { supabase } = ctx;
  const T = ctx.tenant.id;
  const [kb, cfg, contacts, signals, approved, channels, jobs] = await Promise.all([
    supabase.from("kb_documents").select("id", { count: "exact", head: true }).eq("tenant_id", T),
    supabase.from("tenant_config").select("avatar, research").eq("tenant_id", T).single(),
    supabase.from("contacts").select("id", { count: "exact", head: true }).eq("tenant_id", T).eq("segment", "lead"),
    supabase.from("signals").select("id", { count: "exact", head: true }).eq("tenant_id", T),
    supabase.from("content_items").select("id", { count: "exact", head: true }).eq("tenant_id", T).in("status", APPROVED_OR_LATER),
    supabase.from("channels").select("id", { count: "exact", head: true }).eq("tenant_id", T).eq("publish_via", "api").eq("status", "active"),
    supabase.from("jobs").select("kind, status").eq("tenant_id", T).in("status", ["done", "failed"]).order("created_at", { ascending: false }).limit(200),
  ]);

  const lastJob: Record<string, string> = {};
  for (const j of jobs.data ?? []) if (!(j.kind in lastJob)) lastJob[j.kind] = j.status;

  return {
    hired: ctx.active,
    kbDocs: kb.count ?? 0,
    researchEnabled: !!(cfg.data?.research as { enabled?: boolean } | null)?.enabled,
    contacts: contacts.count ?? 0,
    signals: signals.count ?? 0,
    approved: approved.count ?? 0,
    avatarReady: !!(cfg.data?.avatar as { avatar_id?: string | null } | null)?.avatar_id,
    channels: channels.count ?? 0,
    lastJob,
  };
}

/** Kredit terpakai bulan ini dan jatahnya (null = jatah belum diatur tim serahin). Tidak pernah memuat rupiah. */
export async function creditStatus(supabase: Supa, tenantId: string): Promise<{ quota: number | null; used: number }> {
  const { data } = await supabase.rpc("tenant_credit_status", { p_tenant: tenantId });
  const row = (Array.isArray(data) ? data[0] : data) as { quota: number | null; used: number | string } | null;
  return { quota: row?.quota ?? null, used: Number(row?.used ?? 0) };
}

/** Kredit terpakai sejak `since`, opsional per karyawan. */
export async function creditsUsed(supabase: Supa, tenantId: string, since: string, employeeId?: string): Promise<number> {
  const { data } = await supabase.rpc("tenant_credits_used", { p_tenant: tenantId, p_since: since, p_employee: employeeId ?? null });
  return Number(data ?? 0);
}

/** Kuota riset otomatis bulan ini dalam kredit. */
export async function researchBudget(supabase: Supa, tenantId: string): Promise<{ budget: number; used: number }> {
  const { data } = await supabase.rpc("tenant_research_budget", { p_tenant: tenantId });
  const row = (Array.isArray(data) ? data[0] : data) as { budget_credits: number | string | null; used_credits: number | string | null } | null;
  return { budget: Number(row?.budget_credits ?? 0), used: Number(row?.used_credits ?? 0) };
}

export const fmtCredits = (v: number) => `${Math.round(v).toLocaleString("id-ID")} kredit`;

/** Link WhatsApp ke tim serahin untuk merekrut karyawan (NEXT_PUBLIC_WA_NUMBER); null bila nomor belum diatur. */
export function hireLink(employeeName: string, tenantName: string): string | null {
  const num = (process.env.NEXT_PUBLIC_WA_NUMBER ?? "").replace(/\D/g, "");
  if (!num) return null;
  return `https://wa.me/${num}?text=${encodeURIComponent(`Halo tim serahin, saya ingin merekrut ${employeeName} untuk workspace ${tenantName}.`)}`;
}
