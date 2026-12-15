import { memberById } from "@/lib/team";
import type { Vocab } from "@/lib/workspace/vocab";
import { Avatar } from "@/components/office";
import { CopyButton } from "@/components/copy-button";
import type { TMessageKit } from "@/lib/agents/contracts";

export type KitRow = { agent: string; kind: string; body: unknown; created_at: string } | undefined;

/** Latest deliverable of one AI employee, copy-ready, with a button to rewrite it. */
export function KitPanel({ employee, vocab, title, empty, row, busy, run }: {
  employee: string; vocab: Vocab; title: string; empty: string; row: KitRow; busy: boolean; run: () => Promise<void>;
}) {
  const m = memberById(employee, vocab)!;
  const kit = row?.body as TMessageKit | undefined;
  return (
    <section className="card">
      <div className="flex flex-wrap items-start gap-3">
        <Avatar color={m.color} size={44} />
        <div className="min-w-0 flex-1">
          <div className="eyebrow">{m.name} · {m.role}</div>
          <h2 className="h2">{title}</h2>
          <p className="text-sm text-[var(--ink-3)]">
            {busy ? <span className="flex items-center gap-2"><span className="dot-work inline-block h-2 w-2 rounded-full bg-[var(--brand)]" />Sedang menyusun, biasanya 1–2 menit…</span>
              : kit ? <>{kit.summary} <span className="text-xs">· {new Date(row!.created_at).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span></>
              : empty}
          </p>
        </div>
        <form action={run}><button className={kit ? "btn-ghost text-xs" : "btn text-xs"} disabled={busy}>{busy ? "Sedang bekerja…" : kit ? "Susun ulang" : `Minta ${m.name} mulai`}</button></form>
      </div>
      {kit && (
        <div className="mt-4 space-y-2">
          {kit.sections.map((s, i) => (
            <details key={i} className="rounded-xl border border-[var(--brand-line)] p-3" open={i === 0}>
              <summary className="cursor-pointer text-sm font-medium">{s.title} <span className="font-normal text-[var(--ink-3)]">· {s.items.length}</span></summary>
              <p className="mt-1 text-xs text-[var(--ink-3)]">{s.purpose}</p>
              <ul className="mt-2 space-y-2">
                {s.items.map((it, j) => (
                  <li key={j} className="rounded-lg bg-[var(--ground)] p-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-xs font-semibold text-[var(--ink-2)]">{it.label}{it.when ? <span className="font-normal text-[var(--ink-3)]"> · {it.when}</span> : null}</div>
                      <CopyButton text={it.text} />
                    </div>
                    <p className="mt-1 whitespace-pre-line text-sm">{it.text}</p>
                  </li>))}
              </ul>
            </details>))}
          {kit.needs.length > 0 && (
            <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900"><b>Agar lebih tajam, {m.name} butuh:</b> {kit.needs.join(" · ")}</p>)}
        </div>)}
    </section>
  );
}
