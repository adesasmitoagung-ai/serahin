"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export type NavItem = { path: string; label: string; also?: string[]; badge?: number; soon?: boolean };

export function NavLinks({ base, items, small = false, compact = false }: { base: string; items: NavItem[]; small?: boolean; compact?: boolean }) {
  const path = usePathname();
  return (
    <nav className={`flex gap-1 overflow-x-auto md:flex-col ${small || compact ? "mt-1" : "mt-4"}`}>
      {items.map(({ path: p, label, also = [], badge, soon }) => {
        if (soon) return (
          <span key={p} aria-disabled="true" title="Fitur ini segera hadir"
            className={`flex items-center justify-between gap-2 whitespace-nowrap rounded-lg px-3 ${small ? "py-1.5 text-xs" : "py-2 text-sm"} cursor-default text-[var(--ink-3)]`}>
            {label}<span className="rounded-full bg-[var(--brand-soft)] px-1.5 text-[11px] font-semibold text-[var(--brand-ink)]">Segera</span>
          </span>
        );
        const href = p ? `${base}/${p}` : base;
        const active = p ? [p, ...also].some((x) => path.startsWith(`${base}/${x}`)) : path === base;
        return (
          <Link key={p} prefetch={true} href={href} aria-current={active ? "page" : undefined}
            className={`flex items-center justify-between gap-2 whitespace-nowrap rounded-lg px-3 ${small ? "py-1.5 text-xs" : "py-2 text-sm"} transition-colors ${active ? "bg-[var(--brand)] font-medium text-white" : "text-[var(--ink-2)] hover:bg-[var(--brand-soft)]"}`}>
            {label}
            {badge ? <span className={`rounded-full px-1.5 text-[11px] font-semibold ${active ? "bg-white/25 text-white" : "bg-[var(--brand)] text-white"}`}>{badge}</span> : null}
          </Link>
        );
      })}
    </nav>
  );
}
