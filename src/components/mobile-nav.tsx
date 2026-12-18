"use client";
import Link from "next/link";
import { useRef } from "react";
import { usePathname } from "next/navigation";
import { LayoutGrid, X } from "lucide-react";
import { ICONS, matchLen } from "@/components/nav-links";

/** Satu tombol di bar bawah HP. `primary` = tombol Buat konten di tengah. */
export type Tab = { path: string; label: string; icon: string; badge?: number; also?: string[]; primary?: boolean };

/**
 * Navigasi HP: bar bawah berisi menu "Hari ini" + Buat konten + Menu. "Menu" membuka lembar berisi semua divisi
 * (isi sama dengan sidebar desktop, dikirim dari server sebagai children). Lembar tertutup sendiri saat tautan
 * di dalamnya diklik, saat tombol Tutup/Esc ditekan, atau saat latar belakang disentuh.
 */
export function MobileNav({ base, tabs, children }: { base: string; tabs: Tab[]; children: React.ReactNode }) {
  const path = usePathname();
  const sheet = useRef<HTMLDialogElement>(null);
  const best = Math.max(0, ...tabs.map((t) => matchLen(path, base, t.path, t.also)));
  // Halaman di luar bar bawah (mis. Leads) menyalakan tombol Menu supaya pengguna tahu posisinya.
  const elsewhere = best === 0;
  return (
    <>
      <nav aria-label="Menu utama" className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--brand-line)] bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden print:hidden">
        <ul className="grid" style={{ gridTemplateColumns: `repeat(${tabs.length + 1}, minmax(0, 1fr))` }}>
          {tabs.map((t) => {
            const Icon = ICONS[t.icon];
            const active = best > 0 && matchLen(path, base, t.path, t.also) === best;
            const href = t.path ? `${base}/${t.path}` : base;
            if (t.primary) return (
              <li key={t.path} className="flex justify-center">
                <Link href={href} aria-current={active ? "page" : undefined} className="flex flex-col items-center gap-0.5 pb-1.5 pt-1 text-[11px] font-semibold text-[var(--brand-ink)]">
                  <span className="-mt-4 grid h-12 w-12 place-items-center rounded-2xl bg-[var(--brand)] text-white shadow-[0_6px_16px_-6px_var(--brand)] ring-4 ring-white">
                    {Icon && <Icon aria-hidden className="h-6 w-6" strokeWidth={2.25} />}
                  </span>
                  {t.label}
                </Link>
              </li>
            );
            return (
              <li key={t.path}>
                <Link href={href} aria-current={active ? "page" : undefined}
                  className={`flex flex-col items-center gap-1 pb-2 pt-2.5 text-[11px] ${active ? "font-semibold text-[var(--brand)]" : "text-[var(--ink-3)]"}`}>
                  <span className="relative">
                    {Icon && <Icon aria-hidden className="h-[22px] w-[22px]" strokeWidth={active ? 2.25 : 1.75} />}
                    {t.badge ? (
                      <span className="absolute -right-2.5 -top-1.5 min-w-[18px] rounded-full bg-[var(--brand)] px-1 text-center text-[10px] font-semibold leading-[18px] text-white ring-2 ring-white tabular-nums">
                        {t.badge > 99 ? "99+" : t.badge}
                      </span>
                    ) : null}
                  </span>
                  {t.label}
                </Link>
              </li>
            );
          })}
          <li>
            <button type="button" onClick={() => sheet.current?.showModal()} aria-haspopup="dialog"
              className={`flex w-full cursor-pointer flex-col items-center gap-1 pb-2 pt-2.5 text-[11px] ${elsewhere ? "font-semibold text-[var(--brand)]" : "text-[var(--ink-3)]"}`}>
              <LayoutGrid aria-hidden className="h-[22px] w-[22px]" strokeWidth={elsewhere ? 2.25 : 1.75} />
              Menu
            </button>
          </li>
        </ul>
      </nav>
      <dialog ref={sheet} aria-label="Semua menu" className="sheet md:hidden"
        onClick={(e) => {
          const el = e.target as HTMLElement;
          if (el === e.currentTarget || el.closest("a")) e.currentTarget.close();
        }}>
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-between border-b border-[var(--brand-line)] px-4 py-3">
            <span className="text-base font-semibold text-[var(--ink)]">Semua menu</span>
            <button type="button" onClick={() => sheet.current?.close()} className="grid h-10 w-10 cursor-pointer place-items-center rounded-full text-[var(--ink-2)] hover:bg-[var(--brand-soft)]">
              <X aria-hidden className="h-5 w-5" /><span className="sr-only">Tutup menu</span>
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-8 pt-4">{children}</div>
        </div>
      </dialog>
    </>
  );
}
