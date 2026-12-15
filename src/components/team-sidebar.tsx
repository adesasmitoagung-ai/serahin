import Link from "next/link";
import { ROSTER_LABEL, type RosterGroup, type RosterStatus } from "@/lib/workspace/roster";

const DOT: Record<RosterStatus, string> = {
  work: "bg-emerald-500 animate-pulse",
  you: "bg-amber-500",
  idle: "bg-slate-300",
  soon: "bg-transparent ring-1 ring-slate-300",
};

/**
 * Tim AI per divisi: dipakai sidebar dashboard tenant dan pratinjau "Lihat sebagai tenant" di Pusat Kendali,
 * supaya keduanya selalu sama. `base` kosong = tanpa tautan (pratinjau).
 */
export function TeamSidebar({ groups, base }: { groups: RosterGroup[]; base?: string }) {
  if (!groups.length) return null;
  const waiting = groups.flatMap((g) => g.people).filter((p) => p.status === "you").length;
  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between px-3">
        <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--ink-3)]">Tim AI Anda</div>
        {waiting > 0 && <span className="text-[11px] font-semibold text-amber-700">{waiting} menunggu Anda</span>}
      </div>
      {groups.map((g) => (
        <div key={g.room}>
          <div className="flex items-baseline justify-between px-3 text-xs font-semibold text-[var(--ink-2)]" title={g.desc}>
            <span>{g.name}</span><span className="text-[11px] font-normal text-[var(--ink-3)]">{g.people.length}</span>
          </div>
          <ul className="mt-1 space-y-0.5">
            {g.people.map((p) => {
              const body = (
                <>
                  <span className="relative grid h-7 w-7 shrink-0 place-items-center rounded-full text-[11px] font-semibold text-white" style={{ background: p.color }}>
                    {p.name[0]}
                    {p.status && <span className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white ${DOT[p.status]}`} />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm text-[var(--ink)]">{p.name}</span>
                    <span className="block truncate text-[11px] text-[var(--ink-3)]">
                      {p.status ? (p.note ?? ROSTER_LABEL[p.status]) : p.role}
                    </span>
                  </span>
                </>
              );
              const label = p.status ? `${p.name}, ${p.role}: ${p.note ?? ROSTER_LABEL[p.status]}` : `${p.name}, ${p.role}`;
              return (
                <li key={p.id}>
                  {base
                    ? <Link href={`${base}/tim/${p.id}`} aria-label={label} className="flex items-center gap-2 rounded-lg px-3 py-1 hover:bg-[var(--brand-soft)]">{body}</Link>
                    : <div aria-label={label} className="flex items-center gap-2 rounded-lg px-3 py-1">{body}</div>}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      <div className="flex flex-wrap gap-x-3 gap-y-1 px-3 text-[10px] text-[var(--ink-3)]">
        {(["work", "you", "idle"] as const).map((s) => (
          <span key={s} className="inline-flex items-center gap-1"><span className={`h-2 w-2 rounded-full ${DOT[s].replace(" animate-pulse", "")}`} />{ROSTER_LABEL[s]}</span>
        ))}
      </div>
    </div>
  );
}
