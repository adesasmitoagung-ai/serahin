import type { CSSProperties } from "react";
import { requireAdmin } from "@/lib/admin/auth";
import { brand } from "@/lib/brand";
import { EMPLOYEES } from "@/lib/workforce/catalog";
import { AdminNav } from "./nav";

/** Owner-console palette (Dec 11 mockup), scoped to /admin so tenant themes stay untouched. */
const PALETTE = {
  "--brand": "#0F766E", "--brand-ink": "#115E59", "--brand-soft": "#E6F2F0", "--brand-line": "#E3E6E4",
  "--ground": "#F6F7F6", "--ink": "#17201C", "--ink-2": "#3B4641", "--ink-3": "#5F6B66", "--accent": "#14B8A6",
} as CSSProperties;

/**
 * Pusat Kendali: the serahin owner console. Only platform admins reach it; tenants never see it.
 * The sidebar lists every AI employee, like an agent list: open one to see its work and change it live.
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { supabase, email } = await requireAdmin();
  const { count } = await supabase.from("change_requests").select("id", { count: "exact", head: true }).eq("status", "baru");
  const employees = EMPLOYEES.map(({ id, name, role, color, status, team }) => ({ id, name, role, color, status, team }));
  return (
    <div style={PALETTE} className="min-h-screen bg-[var(--ground)] text-[var(--ink)] md:flex">
      <AdminNav brandName={brand.name} employees={employees} newRequests={count ?? 0} email={email} />
      <main className="min-w-0 flex-1">
        <div className="mx-auto w-full max-w-6xl space-y-8 px-4 py-6 md:px-10 md:py-10">{children}</div>
      </main>
    </div>
  );
}
