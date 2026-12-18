import Link from "next/link";

export type KanalTab = "kalender" | "antrean" | "akun" | "kinerja";
const TABS: [KanalTab, string, string][] = [
  ["kalender", "Kalender", ""],
  ["antrean", "Antrean tayang", "/antrean"],
  ["akun", "Akun terhubung", "/akun"],
  ["kinerja", "Kinerja", "/kinerja"],
];

/** Pindah cepat antar empat halaman grup Kanal & Publikasi (sama dengan menu kiri), terutama untuk HP. */
export function KanalTabs({ base, active }: { base: string; active: KanalTab }) {
  return (
    <div>
      <div className="eyebrow">Kanal &amp; Publikasi · Nathan, Pengatur Jadwal Tayang</div>
      <nav aria-label="Kanal & Publikasi" className="-mx-1 mt-2 flex gap-2 overflow-x-auto px-1 pb-1">
        {TABS.map(([id, label, sub]) => (
          <Link key={id} href={`${base}/kanal${sub}`} aria-current={id === active ? "page" : undefined}
            className={`shrink-0 rounded-full border px-4 py-1.5 text-sm ${id === active ? "border-[var(--brand)] bg-[var(--brand)] font-semibold text-white" : "border-[var(--brand-line)] bg-white text-[var(--ink-2)] hover:bg-[var(--brand-soft)]"}`}>{label}</Link>
        ))}
      </nav>
    </div>
  );
}
