"use client";
import { useOptimistic, useTransition } from "react";

/** Optimistic checkbox for a playbook step: ticks instantly, persists in the background. */
export function StepToggle({ done, label, onToggle }: { done: boolean; label: string; onToggle: (done: boolean) => Promise<void> }) {
  const [opt, setOpt] = useOptimistic(done);
  const [, start] = useTransition();
  return (
    <input type="checkbox" aria-label={label} checked={opt}
      onChange={(e) => { const v = e.target.checked; start(async () => { setOpt(v); await onToggle(v); }); }}
      className="mt-1 h-5 w-5 shrink-0 cursor-pointer accent-[var(--brand)]" />
  );
}
