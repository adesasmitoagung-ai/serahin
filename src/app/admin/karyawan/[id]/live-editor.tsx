"use client";
import { useActionState, useState } from "react";
import { saveEmployeeVersion } from "../../console-actions";

type State = { ok: boolean; msg?: string; at?: number };

/**
 * Live settings for one AI employee: edit, preview what changes, then apply. Each apply is a new
 * version (history below), so a bad change is one click to undo.
 */
export function LiveEditor({ employeeId, tenantId, name, current, currentRoute, defaultRoute, suggestions }: {
  employeeId: string; tenantId: string | null; name: string;
  current: string; currentRoute: string | null; defaultRoute: string; suggestions: string[];
}) {
  const [state, action, pending] = useActionState<State, FormData>(saveEmployeeVersion.bind(null, employeeId, tenantId), { ok: false });
  const [text, setText] = useState(current);
  const [route, setRoute] = useState(currentRoute ?? "");
  const [note, setNote] = useState("");
  const [preview, setPreview] = useState(false);

  // Follow the saved version when the page refreshes, and close the preview after a successful apply.
  const [seen, setSeen] = useState({ current, currentRoute, at: state.at });
  if (seen.current !== current || seen.currentRoute !== currentRoute || seen.at !== state.at) {
    setSeen({ current, currentRoute, at: state.at });
    if (seen.current !== current || seen.currentRoute !== currentRoute) { setText(current); setRoute(currentRoute ?? ""); }
    if (seen.at !== state.at && state.ok) { setPreview(false); setNote(""); }
  }

  const changed = text.trim() !== current.trim() || route.trim() !== (currentRoute ?? "");
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const before = new Set(current.split("\n").map((l) => l.trim()).filter(Boolean));
  const after = new Set(lines);

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="instructions" value={text} />
      <input type="hidden" name="model_route" value={route} />
      <input type="hidden" name="note" value={note} />

      {!preview ? (
        <>
          <label className="label">Arahan tambahan untuk {name}
            <textarea value={text} onChange={(e) => setText(e.target.value)} rows={7} maxLength={4000} className="input font-[450] leading-relaxed"
              placeholder={"Satu arahan per baris, misalnya:\nSelalu tutup dengan satu pertanyaan ringan.\nHindari kata \"murah\", pakai \"terjangkau\".\nPakai sapaan Kak untuk calon pembeli."} />
            <span className="mt-1 block text-xs font-normal text-[var(--ink-3)]">{text.length.toLocaleString("id-ID")} / 4.000 karakter · ditambahkan di akhir instruksi dasar, aturan inti dan format jawaban tetap dijaga</span>
          </label>
          <label className="label">Model AI
            <input value={route} onChange={(e) => setRoute(e.target.value)} list={`routes-${employeeId}`} className="input font-mono text-[13px]" placeholder={`${defaultRoute} (bawaan)`} />
            <datalist id={`routes-${employeeId}`}>{suggestions.map((s) => <option key={s} value={s} />)}</datalist>
            <span className="mt-1 block text-xs font-normal text-[var(--ink-3)]">Kosongkan untuk ikut model bawaan. Kalau model ini gagal, serahin otomatis pindah ke cadangan.</span>
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="btn" disabled={!changed} onClick={() => setPreview(true)}>Lihat perubahan</button>
            {changed && <button type="button" className="btn-ghost" onClick={() => { setText(current); setRoute(currentRoute ?? ""); }}>Batalkan</button>}
            {!changed && <span className="text-xs text-[var(--ink-3)]">Ubah arahan atau model untuk melanjutkan.</span>}
            {state.msg && <span key={state.at} role="status" className={`feed-in text-sm ${state.ok ? "text-green-700" : "text-red-700"}`}>{state.ok ? "✓ " : ""}{state.msg}</span>}
          </div>
        </>
      ) : (
        <div className="space-y-4">
          <div className="rounded-xl border border-[var(--brand-line)] bg-[#FAFBFA] p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--ink-3)]">Yang berubah</p>
            <ul className="mt-2 space-y-1 text-sm">
              {[...before].filter((l) => !after.has(l)).map((l) => <li key={`-${l}`} className="rounded bg-red-50 px-2 py-1 text-red-800 line-through decoration-red-300">− {l}</li>)}
              {lines.filter((l) => !before.has(l)).map((l) => <li key={`+${l}`} className="rounded bg-[#E6F2F0] px-2 py-1 text-[#115E59]">+ {l}</li>)}
              {[...before].filter((l) => after.has(l)).map((l) => <li key={`=${l}`} className="px-2 py-1 text-[var(--ink-3)]">{l}</li>)}
              {!lines.length && !before.size && <li className="text-[var(--ink-3)]">Tanpa arahan tambahan.</li>}
              {route.trim() !== (currentRoute ?? "") && (
                <li className="rounded bg-[#E7F0FB] px-2 py-1 text-[#1D4E89]">Model: <code className="font-mono">{currentRoute || `${defaultRoute} (bawaan)`}</code> → <code className="font-mono">{route.trim() || `${defaultRoute} (bawaan)`}</code></li>
              )}
            </ul>
          </div>
          {lines.length > 0 && (
            <div className="rounded-xl border border-dashed border-[#C9D3CE] p-4 text-sm">
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--ink-3)]">Yang dibaca {name} di setiap kerja</p>
              <p className="mt-2 text-[var(--ink-2)]">Arahan tambahan dari tim serahin (wajib diikuti, tetap patuhi skema JSON):</p>
              <ul className="mt-1 list-disc pl-5 text-[var(--ink-2)]">{lines.map((l) => <li key={l}>{l}</li>)}</ul>
            </div>
          )}
          <label className="label">Catatan versi (opsional)
            <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} className="input" placeholder="mis. Penutup lebih lembut sesuai masukan Bu Siwi" />
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <button className="btn" disabled={pending}>{pending ? "Menerapkan…" : "Terapkan sekarang"}</button>
            <button type="button" className="btn-ghost" onClick={() => setPreview(false)} disabled={pending}>Kembali edit</button>
            <span className="text-xs text-[var(--ink-3)]">Berlaku mulai kerja berikutnya. Bisa dipulihkan kapan saja.</span>
          </div>
        </div>
      )}
    </form>
  );
}
