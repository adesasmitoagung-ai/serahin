"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function NavLinks({ base, items }: { base: string; items: readonly (readonly [string, string])[] }) {
  const path = usePathname();
  return (
    <nav className="mt-5 flex gap-1 overflow-x-auto md:flex-col">
      {items.map(([p, label]) => {
        const href = p ? `${base}/${p}` : base;
        const active = p ? path.startsWith(href) : path === base;
        return (
          <Link key={p} prefetch={true} href={href} aria-current={active ? "page" : undefined}
            className={`whitespace-nowrap rounded-lg px-3 py-2 text-sm transition-colors ${active ? "bg-[var(--brand)] font-medium text-white" : "text-[var(--ink-2)] hover:bg-[var(--brand-soft)]"}`}>
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
