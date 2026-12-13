"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { createChangeRequest } from "../console-actions";

type State = { ok: boolean; msg?: string; at?: number };

/**
 * Change request composer. A screenshot can be picked, dropped, or pasted (Cmd/Ctrl+V) anywhere in the form.
 */
export function RequestForm({ area, pageUrl, compact = false }: { area: string; pageUrl?: string; compact?: boolean }) {
  const [state, action, pending] = useActionState<State, FormData>(createChangeRequest, { ok: false });
  const fileRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [preview, setPreview] = useState<string | null>(null);

  function setFile(f: File | null) {
    if (!fileRef.current) return;
    const dt = new DataTransfer();
    if (f) dt.items.add(f);
    fileRef.current.files = dt.files;
    setPreview((old) => { if (old) URL.revokeObjectURL(old); return f ? URL.createObjectURL(f) : null; });
  }

  useEffect(() => {
    if (state.ok) { formRef.current?.reset(); setFile(null); }
  }, [state.ok, state.at]);

  return (
    <form ref={formRef} action={action}
      onPaste={(e) => { const f = [...e.clipboardData.files].find((x) => x.type.startsWith("image/")); if (f) { e.preventDefault(); setFile(f); } }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => { const f = [...e.dataTransfer.files].find((x) => x.type.startsWith("image/")); if (f) { e.preventDefault(); setFile(f); } }}
      className="space-y-4">
      <input type="hidden" name="page_url" value={pageUrl ?? ""} />
      <div className={`grid gap-4 ${compact ? "" : "md:grid-cols-[1fr_200px_160px]"}`}>
        <label className="label">Bagian yang diubah
          <input name="area" defaultValue={area} maxLength={80} className="input" placeholder="mis. Ringkasan, Studio, Karyawan AI · Sekar" />
        </label>
        <label className="label">Jenis
          <select name="kind" defaultValue="tata_letak" className="input">
            <option value="tata_letak">Tampilan / tata letak</option>
            <option value="fitur">Fitur baru</option>
            <option value="perbaikan">Perbaikan</option>
            <option value="lainnya">Lainnya</option>
          </select>
        </label>
        <label className="label">Prioritas
          <select name="priority" defaultValue="normal" className="input">
            <option value="tinggi">Tinggi</option><option value="normal">Normal</option><option value="rendah">Rendah</option>
          </select>
        </label>
      </div>
      <label className="label">Judul singkat
        <input name="title" required minLength={3} maxLength={140} className="input" placeholder="mis. Kartu kredit tenant tampil paling atas" />
      </label>
      <label className="label">Apa yang Bapak mau
        <textarea name="body" rows={compact ? 4 : 5} maxLength={4000} className="input"
          placeholder="Ceritakan seperti ke desainer: apa yang dilihat sekarang, apa yang diinginkan, dan kenapa. Contoh: grafik pemakaian per minggu di atas tabel tenant." />
      </label>
      <div className="flex flex-wrap items-center gap-4">
        <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-[#C9D3CE] bg-[#FAFBFA] px-4 py-3 text-sm text-[var(--ink-3)] hover:border-[var(--brand)]">
          {preview
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={preview} alt="Pratinjau screenshot" className="h-14 w-20 rounded-md border object-cover" />
            : <span className="grid h-14 w-20 place-items-center rounded-md bg-white text-xs">Screenshot</span>}
          <span>Pilih, seret, atau tempel (Ctrl/Cmd+V) screenshot<br /><span className="text-xs">PNG, JPG, WebP, maks 5 MB, opsional</span></span>
          <input ref={fileRef} type="file" name="screenshot" accept="image/png,image/jpeg,image/webp" className="sr-only"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </label>
        {preview && <button type="button" onClick={() => setFile(null)} className="text-xs text-[var(--ink-3)] hover:text-red-700">Hapus screenshot</button>}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button className="btn" disabled={pending}>{pending ? "Mengirim…" : "Kirim permintaan"}</button>
        {state.msg && <span key={state.at} role="status" className={`feed-in text-sm ${state.ok ? "text-green-700" : "text-red-700"}`}>{state.ok ? "✓ " : ""}{state.msg}</span>}
      </div>
    </form>
  );
}
