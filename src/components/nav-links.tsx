"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen, CalendarDays, Camera, CircleCheckBig, Clapperboard, Handshake, House, Images, Lightbulb, Megaphone, Sparkles,
  MessageCircleQuestion, Rocket, Settings, ShieldCheck, UserRound, Users, type LucideIcon,
} from "lucide-react";

/** Ikon garis satu keluarga (Lucide) per fitur; kunci = Feature.key di lib/workspace/features. */
const ICONS: Record<string, LucideIcon> = {
  beranda: House, approval: CircleCheckBig, pertanyaan: MessageCircleQuestion, produksi: Clapperboard, aset: Images,
  karakter: UserRound, rencana: CalendarDays, riset: Lightbulb, leads: Handshake, launch: Rocket, penulis: Megaphone,
  kb: BookOpen, aturan: ShieldCheck, tim: Users, pengaturan: Settings, ide_konten: Sparkles, instagram: Camera,
};

export type NavItem = { path: string; label: string; also?: string[]; badge?: number; soon?: boolean; icon?: string };

export function NavLinks({ base, items, small = false, compact = false }: { base: string; items: NavItem[]; small?: boolean; compact?: boolean }) {
  const path = usePathname();
  // Menu paling spesifik yang cocok (mis. produksi/aset mengalahkan produksi), supaya hanya satu yang menyala.
  const len = (p: string, also: string[] = []) =>
    p ? Math.max(0, ...[p, ...also].filter((x) => path === `${base}/${x}` || path.startsWith(`${base}/${x}/`)).map((x) => x.length)) : path === base ? 1 : 0;
  const best = Math.max(0, ...items.filter((i) => !i.soon).map((i) => len(i.path, i.also)));
  return (
    <nav className={`flex gap-1 overflow-x-auto md:flex-col ${small || compact ? "mt-1" : "mt-4"}`}>
      {items.map(({ path: p, label, also = [], badge, soon, icon }) => {
        const Icon = icon ? ICONS[icon] : undefined;
        if (soon) return (
          <span key={p} aria-disabled="true" title="Fitur ini segera hadir"
            className={`flex items-center justify-between gap-2 whitespace-nowrap rounded-lg px-3 ${small ? "py-1.5 text-xs" : "py-2 text-sm"} cursor-default text-[var(--ink-3)]`}>
            <span className="flex items-center gap-2.5">{Icon && <Icon aria-hidden className="h-4 w-4 shrink-0" strokeWidth={1.75} />}{label}</span>
            <span className="rounded-full bg-[var(--brand-soft)] px-1.5 text-xs font-semibold text-[var(--brand-ink)]">Segera</span>
          </span>
        );
        const href = p ? `${base}/${p}` : base;
        const active = best > 0 && len(p, also) === best;
        return (
          <Link key={p} prefetch={true} href={href} aria-current={active ? "page" : undefined}
            className={`flex items-center justify-between gap-2 whitespace-nowrap rounded-lg px-3 ${small ? "py-1.5 text-xs" : "py-2 text-sm"} transition-colors duration-150 ${active ? "bg-[var(--brand)] font-semibold text-white" : "text-[var(--ink-2)] hover:bg-[var(--brand-soft)]"}`}>
            <span className="flex items-center gap-2.5">{Icon && <Icon aria-hidden className={`h-4 w-4 shrink-0 ${active ? "" : "text-[var(--ink-3)]"}`} strokeWidth={1.75} />}{label}</span>
            {badge ? <span className={`rounded-full px-1.5 text-xs font-semibold ${active ? "bg-white/25 text-white" : "bg-[var(--brand)] text-white"}`}>{badge}</span> : null}
          </Link>
        );
      })}
    </nav>
  );
}
