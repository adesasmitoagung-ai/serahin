import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { NavGroups, type NavGroup, type NavItem } from "@/components/nav-links";
import { MobileNav, type Tab } from "@/components/mobile-nav";
import type { Feature, tenantMenu } from "@/lib/workspace/features";

export type Badges = Record<NonNullable<Feature["badge"]>, number>;

/**
 * Menu kiri + bar bawah HP dari satu daftar fitur (tenantMenu), supaya desktop dan HP tidak pernah berbeda.
 * - "Buat konten" = baris aksi teratas di grup Konten & Produksi (keputusan owner 17 Des), hanya bila bisa membuat video.
 * - Bar bawah HP = menu grup "Hari ini" (Beranda, Persetujuan, Pertanyaan) + Buat konten di tengah + Menu.
 */
export function buildNav(menu: ReturnType<typeof tenantMenu>, badges: Badges, canMake: boolean): { groups: NavGroup[]; tabs: Tab[] } {
  const item = (f: Feature, state: string): NavItem => ({
    path: f.path, label: f.label, icon: f.key, also: f.also, badge: f.badge ? badges[f.badge] : undefined, soon: state === "soon",
  });
  const make: NavItem = { path: "produksi/buat", label: "Buat konten", icon: "buat", accent: true };
  const groups = menu.map((x) => ({
    g: x.group,
    items: [...(x.group === "konten" && canMake ? [make] : []), ...x.items.map((i) => item(i.feature, i.state))],
  }));
  const today = (menu.find((x) => x.group === "hari_ini")?.items ?? [])
    .filter((i) => i.state === "on")
    .map(({ feature: f }): Tab => ({ path: f.path, label: f.short ?? f.label, icon: f.key, also: f.also, badge: f.badge ? badges[f.badge] : undefined }));
  const tabs = canMake ? [...today.slice(0, 2), { path: make.path, label: make.label, icon: "buat", primary: true }, ...today.slice(2)] : today;
  return { groups, tabs };
}

export type ShellProps = {
  base: string;
  name: string;
  roleLabel: string;
  photo?: string | null;
  credit: { used: number; quota: number | null };
  groups: NavGroup[];
  tabs: Tab[];
  /** Ringkasan tim di tombol dropdown: jumlah, yang menunggu pemilik, dan beberapa wajah pertama. */
  teamSummary: { count: number; waiting: number; faces: { name: string; color: string }[] };
  /** Isi dropdown tim (TeamSidebar + tautan rekrut), dirender oleh layout. */
  team: ReactNode;
  style: CSSProperties;
  children: ReactNode;
};

const fmt = (n: number) => Math.round(n).toLocaleString("id-ID");

/**
 * Kerangka dashboard tenant: satu tampilan untuk semua klien (yang beda hanya data + branding).
 * Desktop: sidebar tiga bagian (identitas & kredit tetap di atas, menu bergulir, tim AI terlipat di bawah).
 * HP: kepala ringkas + bar bawah + lembar "Semua menu" berisi menu yang sama dengan desktop.
 */
export function WorkspaceShell({ base, name, roleLabel, photo, credit, groups, tabs, teamSummary, team, style, children }: ShellProps) {
  const pct = credit.quota ? Math.min(100, Math.round((credit.used / credit.quota) * 100)) : 0;
  const left = credit.quota ? Math.max(0, credit.quota - credit.used) : 0;
  const avatar = (size: string) => photo
    // eslint-disable-next-line @next/next/no-img-element
    ? <img src={photo} alt="" className={`${size} shrink-0 rounded-full border-2 border-[var(--brand)] object-cover`} />
    : <span className={`${size} grid shrink-0 place-items-center rounded-full bg-[var(--brand)] font-semibold text-white`}>{name[0]}</span>;
  const identity = (
    <div className="flex items-center gap-3">
      {avatar("h-10 w-10")}
      <div className="min-w-0">
        <div className="truncate font-semibold leading-tight text-[var(--ink)]">{name}</div>
        <div className="text-xs text-[var(--ink-3)]">{roleLabel}</div>
      </div>
    </div>
  );
  // Sesuai draft yang disepakati: saldo kredit di atas menu dan tombol Buat konten. Hanya kredit, tidak pernah rupiah.
  const creditCard = (
    <div className="rounded-xl border border-[var(--brand-line)] bg-[var(--brand-soft)]/40 px-3 py-2.5">
      <div className="flex justify-between text-xs text-[var(--ink-2)]">
        <span>Kredit bulan ini</span>
        <b className="tabular-nums text-[var(--ink)]">{credit.quota ? `${fmt(credit.used)} / ${fmt(credit.quota)}` : fmt(credit.used)}</b>
      </div>
      {credit.quota
        ? <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[var(--brand-line)]"><div className="h-full rounded-full bg-[var(--brand)]" style={{ width: `${pct}%` }} /></div>
        : null}
      <div className="mt-1 text-xs text-[var(--ink-3)]">{credit.quota ? `Sisa ${fmt(left)} kredit` : "Jatah kredit belum diatur tim serahin"}</div>
    </div>
  );
  // Tim AI di bawah menu kerja, terlipat (instruksi owner 16 Des): menu mudah dibaca, tim dibuka bila perlu.
  const teamBlock = (sheet: boolean) => teamSummary.count > 0 && (
    <details className="group">
      <summary className="flex cursor-pointer list-none items-center gap-2.5 rounded-lg px-3 py-2 hover:bg-[var(--brand-soft)] [&::-webkit-details-marker]:hidden">
        <span className="flex -space-x-1.5" aria-hidden>
          {teamSummary.faces.slice(0, 4).map((f) => (
            <span key={f.name} className="grid h-6 w-6 place-items-center rounded-full text-[11px] font-semibold text-white ring-2 ring-white" style={{ background: f.color }}>{f.name[0]}</span>
          ))}
        </span>
        <span className="min-w-0 flex-1">
          <span className={`block font-semibold text-[var(--ink-2)] ${sheet ? "text-sm" : "text-xs"}`}>Tim AI Anda</span>
          <span className={`block text-xs ${teamSummary.waiting ? "font-semibold text-amber-700" : "text-[var(--ink-3)]"}`}>
            {teamSummary.waiting ? `${teamSummary.waiting} menunggu Anda` : `${teamSummary.count} karyawan aktif`}
          </span>
        </span>
        <span aria-hidden className="text-xs text-[var(--ink-3)] transition-transform group-open:rotate-180">▾</span>
      </summary>
      <div className={`mt-2 ${sheet ? "" : "max-h-[45vh] overflow-y-auto"}`}>{team}</div>
    </details>
  );
  return (
    <div data-theme-root className="min-h-screen bg-[var(--ground)] md:flex" style={style}>
      <aside className="hidden border-r border-[var(--brand-line)] bg-white/80 print:hidden md:sticky md:top-0 md:flex md:h-screen md:w-64 md:shrink-0 md:flex-col">
        <div className="shrink-0 space-y-3 px-4 pb-3 pt-4">
          <Link href="/" className="text-xs text-[var(--ink-3)] hover:text-[var(--brand)]">← Semua workspace</Link>
          {identity}
          {creditCard}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto border-t border-[var(--brand-line)] px-2 py-4">
          <NavGroups base={base} groups={groups} />
        </div>
        <div className="shrink-0 border-t border-[var(--brand-line)] px-2 pb-3 pt-2">
          {teamBlock(false)}
          <div className="px-3 pt-2 text-xs text-[var(--ink-3)]">Didukung <b className="text-[var(--brand)]">serahin.ai</b></div>
        </div>
      </aside>
      <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-[var(--brand-line)] bg-white/90 px-4 py-2.5 backdrop-blur print:hidden md:hidden">
        {avatar("h-9 w-9")}
        <div className="min-w-0 flex-1">
          <div className="truncate text-[15px] font-semibold leading-tight text-[var(--ink)]">{name}</div>
          <div className="text-xs text-[var(--ink-3)]">{roleLabel}</div>
        </div>
        <span className="shrink-0 rounded-full border border-[var(--brand-line)] bg-[var(--brand-soft)]/60 px-2.5 py-1 text-xs font-semibold tabular-nums text-[var(--brand-ink)]">
          {credit.quota ? `Sisa ${fmt(left)} kredit` : `${fmt(credit.used)} kredit terpakai`}
        </span>
      </header>
      <MobileNav base={base} tabs={tabs}>
        <div className="space-y-5">
          <div className="space-y-3 px-1">
            <Link href="/" className="text-sm text-[var(--ink-3)] hover:text-[var(--brand)]">← Semua workspace</Link>
            {creditCard}
          </div>
          <NavGroups base={base} groups={groups} size="lg" />
          <div className="border-t border-[var(--brand-line)] pt-3">{teamBlock(true)}</div>
          <div className="px-3 text-xs text-[var(--ink-3)]">Didukung <b className="text-[var(--brand)]">serahin.ai</b></div>
        </div>
      </MobileNav>
      <main className="min-w-0 flex-1 space-y-6 p-4 pb-28 md:p-8 print:p-0">{children}</main>
    </div>
  );
}
