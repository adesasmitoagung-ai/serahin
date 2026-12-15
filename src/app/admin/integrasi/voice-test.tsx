"use client";
import { useActionState } from "react";
import { previewVoice } from "./voice-actions";

const SAMPLE = "Halo! Serum ini mengandung niacinamide lima persen. Pakai dua tetes setiap malam, lalu lihat bedanya dalam dua minggu.";

/** Uji dengar suara narator Studio sebelum memilih suara default di Model & tarif. */
export function VoiceTest({ voices, current }: { voices: readonly { id: string; label: string }[]; current: string }) {
  const [state, action, pending] = useActionState(previewVoice, { ok: false });
  return (
    <form action={action} className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <select name="voice" defaultValue={current} className="input !mt-0 max-w-xs">
          {voices.map((v) => <option key={v.id} value={v.id}>{v.label}{v.id === current ? " · default" : ""}</option>)}
        </select>
        <button className="btn" disabled={pending}>{pending ? "Membuat suara…" : "Dengarkan"}</button>
      </div>
      <textarea name="text" rows={3} maxLength={300} defaultValue={SAMPLE} className="input" />
      {state.msg && <p key={state.at} className={`text-sm ${state.ok ? "text-green-700" : "text-red-700"}`}>{state.msg}</p>}
      {state.audio && <audio key={state.at} src={state.audio} controls autoPlay className="w-full" />}
    </form>
  );
}
