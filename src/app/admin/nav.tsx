"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { TEAMS } from "@/lib/workforce/catalog";

type Emp = { id: string; name: string; role: string; color: string; status: "live" | "beta" | "soon"; team: string | null };

const MENU: { href: string; label: string; icon: string; exact?: boolean; badge?: "requests" }[] = [
  { href: "/admin", label: "Ringkasan", icon: "M3 12h4v8H3zM10 4h4v16h-4zM17 9h4v11h-4z", exact: true },
  { href: "/admin/tenant", label: "Tenant", icon: "M4 20V8l8-4 8 4v12M9 20v-6h6v6" },
  { href: "/admin/fitur", label: "Katalog fitur", icon: "M4 5h7v6H4zM13 5h7v6h-7zM4 13h7v6H4zM13 13h7v6h-7z" },
  { href: "/admin/kredit", label: "Kredit & pemakaian", icon: "M12 3v18M17 7H9.5a2.5 2.5 0 0 0 0 5h5a2.5 2.5 0 0 1 0 5H6" },
  { href: "/admin/karyawan", label: "Karyawan AI", icon: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0", exact: true },
  { href: "/admin/analisa-video", label: "Analisa video", icon: "M4 5h16v14H4zM10 9l5 3-5 3z" },
  { href: "/admin/integrasi", label: "Integrasi & API Key", icon: "M15 7a4 4 0 1 1-3.9 5H8v3H5v-3H3V9h8.1A4 4 0 0 1 15 7z" },
  { href: "/admin/skill", label: "Skill Registry", icon: "M4 6h16M4 12h10M4 18h7M17 15l2 2 3-4" },
  { href: "/admin/model", label: "Model bawaan", icon: "M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 12l8-4.5M12 12v9M12 12L4 7.5" },
  { href: "/admin/permintaan", label: "Permintaan perubahan", icon: "M4 5h16v11H8l-4 4z", badge: "requests" },
];
const LATER = ["Tagihan & MRR", "Isolasi & audit"];

function Icon({ d }: { d: string }) {
  return <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>;
}

export function Avatar({ name, color, size = 26 }: { name: string; color: string; size?: number }) {
  return (
    <span className="grid shrink-0 place-items-center rounded-full font-semibold text-white"
      style={{ background: color, width: size, height: size, fontSize: size * 0.42 }}>{name[0]}</span>
  );
}

export function AdminNav({ brandName, employees, newRequests, email }: { brandName: string; employees: Emp[]; newRequests: number; email: string | null }) {
  const path = usePathname();
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const working = employees.filter((e) => e.status !== "soon");
  /** Employees grouped by division (same order as the Karyawan AI page); live ones first inside each group. */
  const groups = [
    ...TEAMS.map((t) => ({ id: t.id as string, name: t.division, list: employees.filter((e) => e.team === t.id) })),
    { id: "pintu", name: "Konsultasi & Rekrutmen", list: employees.filter((e) => e.team === null) },
  ].filter((g) => g.list.length).map((g) => ({ ...g, list: [...g.list].sort((a, b) => Number(a.status === "soon") - Number(b.status === "soon")) }));
  const item = "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] transition-colors";
  const on = "bg-white/[0.08] text-white";
  const off = "text-[#B9C8C1] hover:bg-white/[0.05] hover:text-white";

  return (
    <aside className="bg-[#0B1512] text-[#DDE7E2] md:sticky md:top-0 md:flex md:h-screen md:w-[272px] md:shrink-0 md:flex-col">
      <div className="flex items-center gap-2.5 px-4 pb-3 pt-4 md:pt-5">
        <span className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-[#14B8A6] to-[#0F766E] text-sm font-bold text-white">s</span>
        <div className="min-w-0">
          <p className="truncate text-[15px] font-semibold leading-tight text-white">{brandName}</p>
          <p className="text-[11px] text-[#7F958B]">Pusat Kendali</p>
        </div>
      </div>

      <nav className="flex gap-1 overflow-x-auto px-2 pb-2 md:block md:flex-1 md:space-y-0.5 md:overflow-y-auto md:pb-4">
        {MENU.map((m) => {
          const active = m.exact ? path === m.href : path === m.href || path.startsWith(`${m.href}/`);
          return (
            <Link key={m.href} href={m.href} prefetch aria-current={active ? "page" : undefined} className={`${item} whitespace-nowrap ${active ? on : off}`}>
              <Icon d={m.icon} />
              <span className="flex-1">{m.label}</span>
              {m.badge === "requests" && newRequests > 0 && (
                <span className="rounded-full bg-[#14B8A6] px-1.5 text-[11px] font-semibold text-[#0B1512]">{newRequests}</span>
              )}
            </Link>
          );
        })}

        <div className="hidden md:block">
          <div className="mt-5 flex items-center justify-between px-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6F857B]">Karyawan AI · {working.length} bekerja</p>
          </div>
          <div className="mt-1.5 space-y-1">
            {groups.map((g) => {
              const isOpen = open[g.id] ?? g.list.some((e) => path.startsWith(`/admin/karyawan/${e.id}`));
              const live = g.list.filter((e) => e.status !== "soon").length;
              return (
                <div key={g.id}>
                  <button type="button" aria-expanded={isOpen} onClick={() => setOpen((o) => ({ ...o, [g.id]: !isOpen }))}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12.5px] font-semibold text-[#C9D6D0] hover:bg-white/[0.05] hover:text-white">
                    <span className={`text-[10px] text-[#7F958B] transition ${isOpen ? "rotate-90" : ""}`} aria-hidden>▸</span>
                    <span className="min-w-0 flex-1 truncate">{g.name}</span>
                    <span className="text-[11px] font-normal text-[#7F958B]">{live}/{g.list.length}</span>
                  </button>
                  {isOpen && (
                    <div className="ml-3 space-y-0.5 border-l border-white/[0.06] pl-1.5">
                      {g.list.map((e) => {
                        const href = `/admin/karyawan/${e.id}`;
                        const active = path.startsWith(href);
                        return (
                          <Link key={e.id} href={href} prefetch={false} aria-current={active ? "page" : undefined}
                            className={`${item} py-1.5 ${active ? on : off} ${e.status === "soon" ? "opacity-60" : ""}`}>
                            <Avatar name={e.name} color={e.color} size={22} />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate leading-tight">{e.name}</span>
                              <span className="block truncate text-[11px] leading-tight text-[#7F958B]">{e.role}</span>
                            </span>
                            {e.status === "beta" && <span className="text-[10px] text-[#F59E0B]">beta</span>}
                            {e.status === "soon" && <span className="text-[10px] text-[#7F958B]">segera</span>}
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <p className="mt-5 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-[#4F6359]">Menyusul</p>
          {LATER.map((l) => <p key={l} className="px-2.5 py-1.5 text-[13px] text-[#4F6359]">{l}</p>)}
        </div>
      </nav>

      <div className="hidden border-t border-white/[0.06] p-3 md:block">
        <Link href={`/admin/permintaan?area=${encodeURIComponent(path)}#baru`} prefetch={false}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#14B8A6] px-3 py-2 text-[13px] font-semibold text-[#0B1512] transition hover:bg-[#2DD4BF]">
          <Icon d="M12 5v14M5 12h14" /> Minta perubahan halaman ini
        </Link>
        <div className="mt-3 flex items-center justify-between gap-2 px-1 text-[11px] text-[#7F958B]">
          <span className="truncate">{email ?? "super-admin"}</span>
          <form action="/auth/signout" method="post"><button className="hover:text-white">Keluar</button></form>
        </div>
      </div>
    </aside>
  );
}
