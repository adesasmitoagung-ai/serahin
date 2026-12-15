import "server-only";
import type { requireTenant } from "@/lib/tenant";
import type { TenantCapabilityFacts } from "./capability-state";

type Supa = Awaited<ReturnType<typeof requireTenant>>["supabase"];

const APPROVED_OR_LATER = ["approved", "producing", "ready", "scheduled", "published"];

/** Data nyata tenant yang menentukan status setiap kemampuan karyawan (semua query lewat RLS user login). */
export async function loadCapabilityFacts(supabase: Supa, tenantId: string): Promise<TenantCapabilityFacts> {
  const T = tenantId;
  const [hires, kb, cfg, contacts, signals, approved, channels, jobs] = await Promise.all([
    supabase.from("tenant_employees").select("employee_id, status, starts_at, ends_at").eq("tenant_id", T),
    supabase.from("kb_documents").select("id", { count: "exact", head: true }).eq("tenant_id", T),
    supabase.from("tenant_config").select("avatar, research").eq("tenant_id", T).single(),
    supabase.from("contacts").select("id", { count: "exact", head: true }).eq("tenant_id", T).eq("segment", "lead"),
    supabase.from("signals").select("id", { count: "exact", head: true }).eq("tenant_id", T),
    supabase.from("content_items").select("id", { count: "exact", head: true }).eq("tenant_id", T).in("status", APPROVED_OR_LATER),
    supabase.from("channels").select("id", { count: "exact", head: true }).eq("tenant_id", T),
    supabase.from("jobs").select("kind, status").eq("tenant_id", T).in("status", ["done", "failed"]).order("created_at", { ascending: false }).limit(200),
  ]);

  const now = Date.now();
  const hired = hires.error
    ? null
    : new Set((hires.data ?? [])
      .filter((h) => ["trial", "active"].includes(h.status) && Date.parse(h.starts_at) <= now && (!h.ends_at || Date.parse(h.ends_at) > now))
      .map((h) => h.employee_id as string));

  const lastJob: Record<string, string> = {};
  for (const j of jobs.data ?? []) if (!(j.kind in lastJob)) lastJob[j.kind] = j.status;

  return {
    hired,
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

/** Teks link WhatsApp ke tim serahin untuk merekrut karyawan (NEXT_PUBLIC_WA_NUMBER); null bila nomor belum diatur. */
export function hireLink(employeeName: string, tenantName: string): string | null {
  const num = (process.env.NEXT_PUBLIC_WA_NUMBER ?? "").replace(/\D/g, "");
  if (!num) return null;
  return `https://wa.me/${num}?text=${encodeURIComponent(`Halo tim serahin, saya ingin merekrut ${employeeName} untuk workspace ${tenantName}.`)}`;
}
