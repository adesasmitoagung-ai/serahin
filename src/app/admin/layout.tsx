import Link from "next/link";
import type { CSSProperties } from "react";
import { requireAdmin } from "@/lib/admin/auth";
import { brand } from "@/lib/brand";
import { AdminNav } from "./nav";

/** Owner-console palette from the Dec 11 mockup, scoped to /admin so tenant themes stay untouched. */
const PALETTE = {
  "--brand": "#0F766E", "--brand-ink": "#115E59", "--brand-soft": "#E6F2F0", "--brand-line": "#E3E6E4",
  "--ground": "#F6F7F6", "--ink": "#17201C", "--ink-2": "#3B4641", "--ink-3": "#55605B",
} as CSSProperties;

/** Pusat Kendali: the serahin owner console. Only platform admins reach it; tenants never see it. */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return (
    <div style={PALETTE} className="min-h-screen bg-[var(--ground)] text-[var(--ink)] md:flex">
      <aside className="bg-[#0E1A16] p-5 text-[#DDE7E2] md:sticky md:top-0 md:h-screen md:w-60 md:shrink-0">
        <p className="text-xl font-semibold text-white">{brand.name}</p>
        <p className="text-xs text-[#9DB2A9]">Pusat Kendali · konsol owner platform</p>
        <AdminNav />
        <Link href="/" className="mt-6 hidden px-3 text-xs text-[#9DB2A9] hover:text-white md:block">← workspace saya</Link>
      </aside>
      <main className="mx-auto w-full max-w-6xl space-y-7 p-4 md:p-10">{children}</main>
    </div>
  );
}
