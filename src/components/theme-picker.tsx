"use client";
import { useState } from "react";
import { PRESETS, themeVars, type Branding } from "@/lib/theme";

/** Preset + custom colours with live preview on the workspace (saved by the surrounding form). */
export function ThemePicker({ initial, disabled }: { initial: Branding; disabled?: boolean }) {
  const base = PRESETS.find((p) => p.id === initial.preset) ?? PRESETS[0];
  const [b, setB] = useState({ preset: base.id as string, primary: initial.primary ?? base.primary, accent: initial.accent ?? base.accent, ground: initial.ground ?? base.ground });
  const apply = (n: typeof b) => {
    setB(n);
    const root = document.querySelector<HTMLElement>("[data-theme-root]");
    if (root) for (const [k, v] of Object.entries(themeVars(n))) root.style.setProperty(k, v);
  };
  return (
    <div>
      <input type="hidden" name="preset" value={b.preset} />
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {PRESETS.map((p) => (
          <button type="button" key={p.id} disabled={disabled} aria-pressed={b.preset === p.id}
            onClick={() => apply({ preset: p.id, primary: p.primary, accent: p.accent, ground: p.ground })}
            className={`rounded-xl border-2 p-3 text-left text-sm ${b.preset === p.id ? "border-[var(--brand)]" : "border-[var(--brand-line)]"}`}>
            <span className="mb-2 flex gap-1">{[p.ground, p.primary, p.accent].map((c) => <i key={c} className="h-5 w-5 rounded-md border border-black/10" style={{ background: c }} />)}</span>
            {p.name}
          </button>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap gap-4">
        {([["primary", "Warna utama"], ["accent", "Warna aksen"], ["ground", "Warna latar"]] as const).map(([k, l]) => (
          <label key={k} className="label flex items-center gap-2">
            <input type="color" name={k} value={b[k]} disabled={disabled} onChange={(e) => apply({ ...b, [k]: e.target.value })} className="h-11 w-14 cursor-pointer rounded-lg border border-[var(--brand-line)] bg-white p-1" />{l}
          </label>
        ))}
      </div>
    </div>
  );
}
