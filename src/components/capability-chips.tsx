import Link from "next/link";
import { STATE_CLASS, STATE_ICON, STATE_LABEL, type CapabilityVM } from "@/lib/workforce/capability-state";

/** Chip ringkas kemampuan (dipakai di kartu karyawan). */
export function CapabilityChips({ caps, max = 3 }: { caps: CapabilityVM[]; max?: number }) {
  if (!caps.length) return null;
  const shown = caps.slice(0, max);
  const rest = caps.length - shown.length;
  return (
    <span className="mt-2 flex flex-wrap gap-1">
      {shown.map((c) => (
        <span key={c.id} title={`${STATE_LABEL[c.state]}${c.hint ? `: ${c.hint}` : ""}`}
          className={`inline-flex max-w-full items-center gap-1 truncate rounded-full border px-2 py-0.5 text-[11px] leading-4 ${STATE_CLASS[c.state]}`}>
          <span aria-hidden="true">{STATE_ICON[c.state]}</span><span className="truncate">{c.label}</span>
        </span>
      ))}
      {rest > 0 && <span className="rounded-full border border-[var(--brand-line)] px-2 py-0.5 text-[11px] leading-4 text-[var(--ink-3)]">+{rest}</span>}
    </span>
  );
}

/** Daftar lengkap kemampuan dengan status, petunjuk, dan link ke halaman tempat memakainya. */
export function CapabilityList({ caps, base }: { caps: CapabilityVM[]; base: string }) {
  if (!caps.length) return <p className="text-sm text-[var(--ink-3)]">Belum ada kemampuan yang tercatat.</p>;
  const href = (route: string) => (route ? `${base}/${route}` : base);
  return (
    <ul className="grid gap-2">
      {caps.map((c) => (
        <li key={c.id} className="rounded-xl border border-[var(--brand-line)] bg-white p-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="font-medium text-[var(--ink)]">{c.label}{c.status === "beta" && <span className="badge ml-2 align-middle">beta</span>}</div>
              <p className="mt-0.5 text-sm text-[var(--ink-2)]">{c.desc}</p>
            </div>
            <span className={`shrink-0 rounded-full border px-2 py-0.5 text-xs font-medium ${STATE_CLASS[c.state]}`}>
              <span aria-hidden="true">{STATE_ICON[c.state]} </span>{STATE_LABEL[c.state]}
            </span>
          </div>
          {(c.hint || (c.state === "siap" && c.route !== undefined)) && (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-[var(--ink-3)]">{c.hint}</span>
              {c.state === "siap" || c.state === "gangguan"
                ? c.route !== undefined && <Link href={href(c.route)} className="font-medium text-[var(--brand)]">Buka →</Link>
                : c.state === "data" && c.hintRoute && <Link href={href(c.hintRoute)} className="font-medium text-[var(--brand)]">Lengkapi →</Link>}
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
