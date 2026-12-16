/**
 * Bingkai visual untuk menampilkan hasil kerja tim AI: layar HP 9:16 (video), tumpukan foto, dan wajah model.
 * Dipakai di etalase Buat konten, Beranda, dan Hasil produksi supaya setiap fitur terlihat hasilnya, bukan hanya namanya.
 * Tanpa gambar, bingkai menampilkan ilustrasi dari warna brand tenant (bukan contoh palsu).
 */

/* eslint-disable @next/next/no-img-element */

export function PhoneFrame({ src, alt, caption, className = "" }: { src?: string | null; alt: string; caption?: string; className?: string }) {
  return (
    <div className={`relative aspect-[9/16] overflow-hidden rounded-[22px] border-[5px] border-[var(--ink)] bg-[var(--ink)] shadow-[0_18px_40px_-18px_rgba(42,21,32,.55)] ${className}`}>
      {src
        ? <img src={src} alt={alt} loading="lazy" className="h-full w-full object-cover" />
        : <div aria-hidden className="h-full w-full bg-[linear-gradient(160deg,var(--brand)_0%,var(--brand-ink)_70%)]">
            <div className="absolute inset-x-[14%] top-[22%] h-[34%] rounded-2xl bg-white/15" />
            <div className="absolute inset-x-[14%] top-[62%] space-y-1.5">
              <div className="h-2 w-4/5 rounded-full bg-white/70" />
              <div className="h-2 w-3/5 rounded-full bg-white/40" />
            </div>
          </div>}
      <div aria-hidden className="absolute left-1/2 top-1.5 h-1.5 w-10 -translate-x-1/2 rounded-full bg-black/40" />
      {caption && (
        <div className="absolute inset-x-2 bottom-2 rounded-lg bg-black/55 px-2 py-1.5 text-xs font-semibold leading-snug text-white">{caption}</div>
      )}
    </div>
  );
}

/** Tumpukan foto miring: "bahan" yang diberikan klien (foto produk, referensi). */
export function PhotoStack({ srcs, alt }: { srcs: (string | null)[]; alt: string }) {
  const list = srcs.filter(Boolean).slice(0, 3) as string[];
  const tilt = ["-rotate-6", "rotate-3", "-rotate-1"];
  return (
    <div className="relative aspect-[4/5] w-full">
      {(list.length ? list : [null, null, null]).map((s, i) => (
        <div key={i} className={`absolute inset-[8%] overflow-hidden rounded-xl border-4 border-white bg-[var(--brand-soft)] shadow-md ${tilt[i]}`} style={{ zIndex: i }}>
          {s ? <img src={s} alt={i === list.length - 1 ? alt : ""} loading="lazy" className="h-full w-full object-cover" />
            : <div aria-hidden className="h-full w-full bg-[linear-gradient(135deg,var(--brand-soft),var(--brand-line))]" />}
        </div>
      ))}
    </div>
  );
}

/** Kisi 2×2 wajah kandidat model AI. */
export function FaceGrid({ srcs }: { srcs: (string | null)[] }) {
  const real = srcs.filter(Boolean) as string[];
  // Wajah asli saja bila ada (2–4); tanpa wajah, empat siluet sebagai ilustrasi.
  const list: (string | null)[] = real.length ? real.slice(0, 4) : [null, null, null, null];
  return (
    <div className={`grid w-full gap-1.5 ${list.length === 3 ? "grid-cols-3" : "grid-cols-2"} ${list.length <= 2 ? "aspect-[2/1.25]" : list.length === 3 ? "aspect-[3/1.6]" : "aspect-square"}`}>
      {list.map((s, i) => (
        <div key={i} className="overflow-hidden rounded-xl bg-[var(--brand-soft)]">
          {s ? <img src={s} alt={`Kandidat wajah ${i + 1}`} loading="lazy" className="h-full w-full object-cover" />
            : <div aria-hidden className="relative h-full w-full">
                <div className="absolute left-1/2 top-[20%] h-[38%] w-[38%] -translate-x-1/2 rounded-full bg-[var(--brand-line)]" />
                <div className="absolute bottom-0 left-1/2 h-[30%] w-[70%] -translate-x-1/2 rounded-t-full bg-[var(--brand-line)]" />
              </div>}
        </div>
      ))}
    </div>
  );
}

/** Lembar naskah: baris scene dengan detik, untuk fitur Naskah saja. */
export function ScriptSheet({ lines }: { lines: string[] }) {
  const rows = lines.length ? lines.slice(0, 4) : ["Hook 2 detik pertama", "Masalah pembeli", "Solusi dari produk", "Ajakan pesan"];
  return (
    <div className="w-full rounded-xl border border-[var(--brand-line)] bg-white p-3 shadow-sm">
      <div className="text-xs font-semibold text-[var(--ink-3)]">Naskah 30 detik</div>
      <ol className="mt-2 space-y-2">
        {rows.map((l, i) => (
          <li key={i} className="flex gap-2 text-xs leading-snug">
            <span className="shrink-0 rounded bg-[var(--brand-soft)] px-1.5 py-0.5 font-semibold tabular-nums text-[var(--brand-ink)]">{i * 7}s</span>
            <span className="text-[var(--ink-2)]">{l}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/**
 * Papan cerita video per scene: gambar scene yang sudah jadi, atau kotak teks narator bila gambarnya belum dibuat.
 * Supaya klien bisa menilai video dari visualnya sebelum menyetujui, bukan dari judul saja.
 */
export function SceneStrip({ images, scenes }: { images: (string | null)[]; scenes: { seconds?: number; voiceover?: string; visual?: string }[] }) {
  const n = Math.max(images.filter(Boolean).length, scenes.length);
  if (!n) return null;
  const at = (i: number) => scenes.slice(0, i).reduce((t, s) => t + (s.seconds ?? 7), 0);
  return (
    <ol className="grid grid-cols-4 gap-1.5" aria-label="Papan cerita per scene">
      {Array.from({ length: Math.min(n, 4) }).map((_, i) => {
        const src = images[i] ?? null;
        const sc = scenes[i];
        return (
          <li key={i} className="relative aspect-[9/16] overflow-hidden rounded-lg bg-[var(--ground-2)]">
            {src
              ? <img src={src} alt={sc?.voiceover ? `Scene ${i + 1}: ${sc.voiceover}` : `Scene ${i + 1}`} loading="lazy" className="h-full w-full object-cover" />
              : <div className="flex h-full items-end bg-[linear-gradient(160deg,var(--brand-soft),var(--brand-line))] p-1.5 text-xs leading-tight text-[var(--brand-ink)]">{sc?.voiceover ?? sc?.visual ?? ""}</div>}
            <span className="absolute left-1 top-1 rounded bg-black/55 px-1 text-xs font-semibold tabular-nums text-white">{at(i)}s</span>
          </li>
        );
      })}
    </ol>
  );
}
