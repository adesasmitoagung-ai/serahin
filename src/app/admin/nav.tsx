"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/admin", label: "Ringkasan bisnis", exact: true },
  { href: "/admin/tenant", label: "Tenant" },
  { href: "/admin/provider", label: "Provider & biaya AI" },
  { href: "/admin/model", label: "Model bawaan" },
];

/** Planned sections from the owner-console mockup (Dec 11), shown so the map stays complete. */
const LATER = ["Katalog karyawan AI", "Peluang upsell", "Isolasi & audit"];

export function AdminNav() {
  const path = usePathname();
  return (
    <nav className="mt-5 flex gap-1 overflow-x-auto md:flex-col">
      {ITEMS.map(({ href, label, exact }) => {
        const active = exact ? path === href : path.startsWith(href);
        return (
          <Link key={href} href={href} prefetch aria-current={active ? "page" : undefined}
            className={`whitespace-nowrap rounded-lg px-3 py-2.5 text-sm transition-colors ${active ? "bg-[#1D2F28] text-white" : "text-[#C9D6D0] hover:bg-[#16241F] hover:text-white"}`}>
            {label}
          </Link>
        );
      })}
      <div className="hidden md:block">
        <p className="mt-6 px-3 text-[11px] uppercase tracking-wide text-[#6F857B]">Menyusul</p>
        {LATER.map((l) => <p key={l} className="px-3 py-2 text-sm text-[#6F857B]">{l}</p>)}
      </div>
    </nav>
  );
}
