"use client";

import { useId, useState } from "react";
import { UploadCloud, FileCheck2 } from "lucide-react";

/**
 * Pengganti <input type="file"> bawaan browser ("Choose File / No file chosen") yang membingungkan klien.
 * Tetap input file asli (jadi form server action tidak berubah), hanya tampilannya: kotak unggah
 * dengan petunjuk jenis file dan nama file yang dipilih.
 */
export function FilePicker({
  name, accept, multiple, required, disabled, hint, label = "Pilih file", compact,
}: {
  name: string; accept?: string; multiple?: boolean; required?: boolean; disabled?: boolean;
  hint?: string; label?: string; compact?: boolean;
}) {
  const id = useId();
  const [files, setFiles] = useState<string[]>([]);
  const picked = files.length > 0;
  return (
    <label htmlFor={id}
      className={`relative flex cursor-pointer items-center gap-3 rounded-xl border-2 border-dashed px-4 transition-colors duration-150 focus-within:border-[var(--brand)] focus-within:ring-2 focus-within:ring-[var(--brand-soft)] ${compact ? "min-h-12 py-2" : "min-h-16 py-3"} ${picked ? "border-[var(--brand)] bg-[var(--brand-soft)]" : "border-[var(--brand-line)] bg-[var(--ground)] hover:border-[var(--brand)] hover:bg-white"} ${disabled ? "pointer-events-none opacity-50" : ""}`}>
      <input id={id} type="file" name={name} accept={accept} multiple={multiple} required={required} disabled={disabled}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        onChange={(e) => setFiles(Array.from(e.target.files ?? []).map((f) => f.name))} />
      {picked ? <FileCheck2 aria-hidden className="h-5 w-5 shrink-0 text-[var(--brand)]" /> : <UploadCloud aria-hidden className="h-5 w-5 shrink-0 text-[var(--brand)]" />}
      <span className="min-w-0 text-sm">
        <span className="block truncate font-semibold text-[var(--ink)]">
          {picked ? (files.length === 1 ? files[0] : `${files.length} file dipilih`) : label}
        </span>
        <span className="block text-xs text-[var(--ink-3)]">{picked ? "Klik untuk mengganti" : hint}</span>
      </span>
    </label>
  );
}
