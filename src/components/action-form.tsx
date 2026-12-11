"use client";
import { useActionState } from "react";

type State = { ok: boolean; msg?: string; at?: number };

/** A form bound to a server action that returns {ok,msg}: inline result, pending state, no page reload. */
export function ActionForm({ action, children, submit = "Simpan", className = "", disabled = false, compact = false }: {
  action: (prev: State, fd: FormData) => Promise<State>;
  children: React.ReactNode;
  submit?: string;
  className?: string;
  disabled?: boolean;
  compact?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, { ok: false });
  return (
    <form action={formAction} className={className}>
      {children}
      <div className={`flex flex-wrap items-center gap-3 ${compact ? "" : "mt-4"}`}>
        {!disabled && <button className="btn" disabled={pending}>{pending ? "Menyimpan…" : submit}</button>}
        {state.msg && (
          <span key={state.at} role="status" className={`feed-in text-sm ${state.ok ? "text-green-700" : "text-red-700"}`}>
            {state.ok ? "✓ " : ""}{state.msg}
          </span>
        )}
      </div>
    </form>
  );
}
