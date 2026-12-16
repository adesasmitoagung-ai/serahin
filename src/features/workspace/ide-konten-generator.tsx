"use client";
import { useActionState, useState } from "react";
import type { MasterVM, Selection, StepRec } from "@/lib/content/recommend";

type State = { ok: boolean; msg?: string; at?: number };
type Opt = { key: string; label: string; sub?: string; warn?: boolean };

const DURATIONS: Opt[] = [
  { key: "15", label: "15 detik", sub: "2 adegan" }, { key: "30", label: "30 detik", sub: "4 adegan" },
  { key: "45", label: "45 detik", sub: "6 adegan" }, { key: "60", label: "60 detik", sub: "8 adegan" },
];

/** Generator 6 langkah (mode 1 terpandu). Pilihan dari master data tenant; saran tiap langkah dihitung di server. */
export function IdeKontenGenerator({ masters, rec, initial, action, base, credits }: {
  masters: MasterVM[];
  rec: StepRec[];
  initial: Selection;
  action: (prev: State, fd: FormData) => Promise<State>;
  base: string;
  credits: string;
}) {
  const [state, formAction, pending] = useActionState(action, { ok: false });
  const [step, setStep] = useState(1);
  const [sel, setSel] = useState<Selection>(initial);
  const [note, setNote] = useState("");
  const of = (k: string): Opt[] => masters.filter((m) => m.kind === k && m.active).map((m) => ({
    key: m.key, label: m.label, warn: !!m.data.needs_check,
    sub: String(m.data.hint ?? m.data.want ?? [m.data.category, typeof m.data.funnel === "string" ? m.data.funnel.toUpperCase() : ""].filter(Boolean).join(" · ")),
  }));
  const groups: { title: string; lead: string; fields: { key: keyof Selection; label: string; opts: Opt[]; optional?: boolean }[] }[] = [
    { title: "Tujuan kampanye", lead: "Apa yang ingin dicapai video ini?", fields: [{ key: "objective", label: "Tujuan", opts: of("objective") }] },
    { title: "Funnel dan angle", lead: "Di tahap mana penonton berada, dan dari sudut mana ceritanya.", fields: [{ key: "funnel", label: "Tahap funnel", opts: of("funnel") }, { key: "angle", label: "Angle", opts: of("angle") }] },
    { title: "Persona", lead: "Untuk siapa video ini dibuat?", fields: [{ key: "persona", label: "Persona", opts: of("persona") }] },
    { title: "Arah kreatif", lead: "Format video dan jenis hook.", fields: [{ key: "format", label: "Format", opts: of("format") }, { key: "hook_type", label: "Tipe hook (boleh dikosongkan, AI memberi beberapa jenis)", opts: of("hook_type"), optional: true }] },
    { title: "Platform dan durasi", lead: "Di mana video tayang dan berapa lama.", fields: [{ key: "platform", label: "Platform", opts: of("platform") }, { key: "duration", label: "Durasi", opts: DURATIONS }] },
  ];
  const name = (k: keyof Selection) => {
    if (!sel[k]) return k === "hook_type" ? "Biar AI pilih" : "-";
    const o = groups.flatMap((g) => g.fields).find((f) => f.key === k)?.opts.find((x) => x.key === sel[k]);
    return o?.label ?? sel[k];
  };
  const cur = groups[step - 1];
  const r = rec[step - 1];

  return (
    <div className="grid gap-4 lg:grid-cols-[220px_1fr]">
      <ol className="card space-y-1 self-start text-sm" aria-label="Langkah">
        {[...groups.map((g) => g.title), "Ringkasan"].map((t, i) => (
          <li key={t}>
            <button type="button" onClick={() => setStep(i + 1)} aria-current={step === i + 1 ? "step" : undefined}
              className={`w-full rounded-lg px-3 py-2 text-left ${step === i + 1 ? "bg-[var(--brand-soft)] font-semibold text-[var(--brand-ink)]" : "text-[var(--ink-2)] hover:bg-[var(--ground-2)]"}`}>
              {i + 1}. {t}
            </button>
          </li>
        ))}
        <li className="pt-2">
          <button type="button" className="btn-ghost w-full" onClick={() => { setSel(Object.assign({}, sel, ...rec.map((x) => x.sel))); setStep(6); }}>
            Pakai semua saran
          </button>
        </li>
      </ol>

      <section className="card space-y-4">
        {cur ? (
          <>
            <div>
              <h2 className="section-title">{cur.title}</h2>
              <p className="text-sm text-[var(--ink-3)]">{cur.lead}</p>
            </div>
            {r?.reason && (
              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--brand-line)] bg-[var(--brand-soft)] p-3 text-sm">
                <span className="min-w-0 flex-1"><b>Saran:</b> {r.reason}</span>
                <button type="button" className="btn-ghost !py-1.5 text-xs" onClick={() => setSel({ ...sel, ...r.sel })}>Pakai saran</button>
              </div>
            )}
            {cur.fields.map((f) => (
              <fieldset key={f.key} className="space-y-2">
                <legend className="text-sm font-semibold">{f.label}</legend>
                {!f.opts.length && <p className="text-sm text-[var(--ink-3)]">Belum ada pilihan. Tambahkan di tab Angle atau Persona.</p>}
                <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                  {f.optional && (
                    <button type="button" onClick={() => setSel({ ...sel, [f.key]: "" })} aria-pressed={!sel[f.key]}
                      className={`rounded-xl border p-3 text-left text-sm ${!sel[f.key] ? "border-[var(--brand)] bg-[var(--brand-soft)]" : "border-[var(--brand-line)] bg-white"}`}>
                      <span className="font-semibold">Biar AI pilih</span>
                      <span className="block text-xs text-[var(--ink-3)]">Hook dari beberapa jenis</span>
                    </button>
                  )}
                  {f.opts.map((o) => {
                    const on = sel[f.key] === o.key;
                    return (
                      <button key={o.key} type="button" onClick={() => setSel({ ...sel, [f.key]: o.key })} aria-pressed={on}
                        className={`rounded-xl border p-3 text-left text-sm ${on ? "border-[var(--brand)] bg-[var(--brand-soft)]" : "border-[var(--brand-line)] bg-white hover:border-[var(--brand)]"}`}>
                        <span className="font-semibold">{o.label}</span>
                        {o.sub && <span className="block text-xs text-[var(--ink-3)]">{o.sub}</span>}
                        {o.warn && <span className="mt-1 inline-block text-xs text-amber-800">Perlu dicek ke penulis dulu</span>}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            ))}
            <div className="flex justify-between">
              <button type="button" className="btn-ghost" disabled={step === 1} onClick={() => setStep(step - 1)}>Kembali</button>
              <button type="button" className="btn" onClick={() => setStep(step + 1)}>Lanjut</button>
            </div>
          </>
        ) : (
          <form action={formAction} className="space-y-4">
            <input type="hidden" name="_base" value={base} />
            {(Object.keys(sel) as (keyof Selection)[]).map((k) => <input key={k} type="hidden" name={k} value={sel[k]} />)}
            <div>
              <h2 className="section-title">Ringkasan</h2>
              <p className="text-sm text-[var(--ink-3)]">Periksa pilihan Anda, lalu buat paketnya.</p>
            </div>
            <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
              {([["objective", "Tujuan"], ["funnel", "Funnel"], ["angle", "Angle"], ["persona", "Persona"], ["format", "Format"], ["hook_type", "Tipe hook"], ["platform", "Platform"], ["duration", "Durasi"]] as [keyof Selection, string][]).map(([k, l]) => (
                <div key={k} className="flex justify-between gap-3 border-b border-[var(--brand-line)] py-1.5"><dt className="text-[var(--ink-3)]">{l}</dt><dd className="text-right font-medium">{name(k)}</dd></div>
              ))}
            </dl>
            <label className="label">Arahan tambahan (opsional)
              <textarea name="note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={3} className="input" placeholder="Misalnya: tekankan bahwa kursi launch terbatas" />
            </label>
            <p className="text-sm text-[var(--ink-3)]">
              Paket berisi ringkasan strategi, 3 konsep, minimal 5 hook, naskah, storyboard per adegan, prompt visual AI, arahan voice-over,
              dan paket sosmed. Hanya teks, tanpa gambar atau video. Perkiraan biaya {credits}.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" className="btn-ghost" onClick={() => setStep(5)}>Kembali</button>
              <button className="btn" disabled={pending || !sel.duration}>{pending ? "Mengirim…" : "Buat paket konten"}</button>
              {state.msg && <span role="status" className={`text-sm ${state.ok ? "text-green-700" : "text-red-700"}`}>{state.msg}</span>}
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
