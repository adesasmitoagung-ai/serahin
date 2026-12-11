import Link from "next/link";

/** "Kalender konten" groups the daily plan and the publishing schedule. */
export function CalendarTabs({ slug, active }: { slug: string; active: "rencana" | "jadwal" }) {
  const tabs = [["rencana", "Rencana harian"], ["jadwal", "Jadwal tayang"]] as const;
  return (
    <div>
      <div className="eyebrow">Kalender konten</div>
      <nav className="mt-2 flex gap-2">
        {tabs.map(([id, label]) => (
          <Link key={id} href={`/t/${slug}/${id}`} aria-current={id === active ? "page" : undefined}
            className={`rounded-full border px-4 py-1.5 text-sm ${id === active ? "border-[var(--brand)] bg-[var(--brand)] text-white" : "border-[var(--brand-line)] bg-white hover:bg-[var(--brand-soft)]"}`}>{label}</Link>
        ))}
      </nav>
    </div>
  );
}
