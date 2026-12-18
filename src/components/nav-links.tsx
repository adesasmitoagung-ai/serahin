"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen, CalendarDays, ChartColumn, Link2, ListOrdered, CircleCheckBig, Clapperboard, Handshake, House, Images, Lightbulb, Megaphone, Plus, Sparkles,
  MessageCircleQuestion, Rocket, Settings, ShieldCheck, UserRound, Users, type LucideIcon,
} from "lucide-react";
import { GROUP_LABEL, type FeatureGroup } from "@/lib/workspace/features";

/** Ikon garis satu keluarga (Lucide) per fitur; kunci = Feature.key di lib/workspace/features. */
export const ICONS: Record<string, LucideIcon> = {
  beranda: House, approval: CircleCheckBig, pertanyaan: MessageCircleQuestion, produksi: Clapperboard, aset: Images,
  karakter: UserRound, rencana: CalendarDays, riset: Lightbulb, leads: Handshake, launch: Rocket, penulis: Megaphone,
  kb: BookOpen, aturan: ShieldCheck, tim: Users, pengaturan: Settings, ide_konten: Sparkles, buat: Plus,
  kanal_antrean: ListOrdered, kanal_akun: Link2, kanal_kinerja: ChartColumn,
};

/** `accent` = baris aksi "Buat konten" di grup Konten & Produksi. */
export type NavItem = { path: string; label: string; also?: string[]; badge?: number; soon?: boolean; icon?: string; accent?: boolean };
export type NavGroup = { g: FeatureGroup; items: NavItem[] };

/** Panjang segmen yang cocok dengan URL sekarang (0 = tidak cocok). Menu paling spesifik yang menang. */
export function matchLen(path: string, base: string, p: string, also: string[] = []): number {
  if (!p) return path === base ? 1 : 0;
  return Math.max(0, ...[p, ...also].filter((x) => path === `${base}/${x}` || path.startsWith(`${base}/${x}/`)).map((x) => x.length));
}
export function bestMatch(path: string, base: string, items: NavItem[]): number {
  return Math.max(0, ...items.filter((i) => !i.soon).map((i) => matchLen(path, base, i.path, i.also)));
}

/**
 * Daftar menu. `size="lg"` untuk lembar menu di HP (sasaran sentuh 44px). `best` dari NavGroups supaya hanya satu
 * menu yang menyala di seluruh sidebar (mis. produksi/buat mengalahkan produksi).
 */
export function NavLinks({ base, items, small = false, compact = false, size = "md", best }: {
  base: string; items: NavItem[]; small?: boolean; compact?: boolean; size?: "md" | "lg"; best?: number;
}) {
  const path = usePathname();
  const top = best ?? bestMatch(path, base, items);
  const pad = small ? "py-1.5 text-xs" : size === "lg" ? "py-2.5 text-[15px]" : "py-2 text-sm";
  return (
    <nav className={`flex gap-0.5 overflow-x-auto md:flex-col ${size === "lg" ? "flex-col" : ""} ${small || compact ? "mt-1" : "mt-4"}`}>
      {items.map(({ path: p, label, also = [], badge, soon, icon, accent }) => {
        const Icon = icon ? ICONS[icon] : undefined;
        if (soon) return (
          <span key={p} aria-disabled="true" title="Fitur ini segera hadir"
            className={`flex items-center justify-between gap-2 whitespace-nowrap rounded-lg px-3 ${pad} cursor-default text-[var(--ink-3)]`}>
            <span className="flex items-center gap-2.5">{Icon && <Icon aria-hidden className="h-4 w-4 shrink-0" strokeWidth={1.75} />}{label}</span>
            <span className="rounded-full bg-[var(--brand-soft)] px-1.5 text-xs font-semibold text-[var(--brand-ink)]">Segera</span>
          </span>
        );
        const href = p ? `${base}/${p}` : base;
        const active = top > 0 && matchLen(path, base, p, also) === top;
        if (accent) return (
          <Link key={p} prefetch={true} href={href} aria-current={active ? "page" : undefined}
            className={`flex items-center gap-2.5 whitespace-nowrap rounded-lg px-3 ${pad} font-semibold transition-colors duration-150 ${active ? "bg-[var(--brand)] text-white" : "text-[var(--brand-ink)] hover:bg-[var(--brand-soft)]"}`}>
            <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-md ${active ? "bg-white/20" : "bg-[var(--brand)] text-white"}`}>
              {Icon && <Icon aria-hidden className="h-3.5 w-3.5" strokeWidth={2.5} />}
            </span>
            {label}
          </Link>
        );
        return (
          <Link key={p} prefetch={true} href={href} aria-current={active ? "page" : undefined}
            className={`flex items-center justify-between gap-2 whitespace-nowrap rounded-lg px-3 ${pad} transition-colors duration-150 ${active ? "bg-[var(--brand)] font-semibold text-white" : "text-[var(--ink-2)] hover:bg-[var(--brand-soft)]"}`}>
            <span className="flex items-center gap-2.5">{Icon && <Icon aria-hidden className={`h-4 w-4 shrink-0 ${active ? "" : "text-[var(--ink-3)]"}`} strokeWidth={1.75} />}{label}</span>
            {badge ? <span className={`min-w-5 rounded-full px-1.5 text-center text-xs font-semibold tabular-nums ${active ? "bg-white/25 text-white" : "bg-[var(--brand)] text-white"}`}>{badge}</span> : null}
          </Link>
        );
      })}
    </nav>
  );
}

/**
 * Menu per divisi dengan judul grup. Dipakai sidebar dashboard klien, lembar menu HP, dan ruang kerja tenant di
 * Pusat Kendali, supaya ketiganya selalu sama.
 */
export function NavGroups({ base, groups, size = "md" }: { base: string; groups: NavGroup[]; size?: "md" | "lg" }) {
  const path = usePathname();
  const best = bestMatch(path, base, groups.flatMap((x) => x.items));
  return (
    <div className="space-y-5">
      {groups.map(({ g, items }) => (
        <section key={g} aria-label={GROUP_LABEL[g]}>
          <h2 className={`px-3 font-semibold text-[var(--ink-3)] ${size === "lg" ? "text-[13px]" : "text-xs"}`}>{GROUP_LABEL[g]}</h2>
          <NavLinks base={base} items={items} compact size={size} best={best} />
        </section>
      ))}
    </div>
  );
}
