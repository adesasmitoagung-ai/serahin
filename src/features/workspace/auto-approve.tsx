import { setAutoApprove } from "@/app/t/[slug]/studio-actions";

const LEVELS = [
  { value: "off", label: "Mati", hint: "Semua video menunggu klik Anda" },
  { value: "80", label: "Skor 80+", hint: "Longgar: lebih banyak video jalan sendiri" },
  { value: "90", label: "Skor 90+", hint: "Seimbang: disarankan" },
  { value: "95", label: "Skor 95+", hint: "Ketat: hanya naskah yang hampir sempurna" },
];

/**
 * Pengaturan lolos otomatis di Ruang Video. Video Studio yang lolos cek Tari dengan skor mencapai ambang
 * langsung masuk produksi. Hanya owner/admin yang bisa mengubah; peran lain melihat statusnya saja.
 */
export function AutoApprovePanel({ slug, score, canEdit, autoCount }: {
  slug: string; score: number | null; canEdit: boolean; autoCount: number;
}) {
  const current = score == null ? "off" : String(score);
  const known = LEVELS.some((l) => l.value === current);
  const levels = known ? LEVELS : [...LEVELS, { value: current, label: `Skor ${current}+`, hint: "Ambang khusus" }];
  const on = score != null;
  return (
    <section aria-labelledby="lolos-otomatis" className={`card flex flex-col gap-4 !p-4 lg:flex-row lg:items-center ${on ? "border-[var(--brand)] bg-[var(--brand-soft)]" : ""}`}>
      <div className="min-w-0 lg:max-w-md">
        <h2 id="lolos-otomatis" className="flex flex-wrap items-center gap-2 font-semibold">
          Lolos otomatis
          <span className={`badge ${on ? "!bg-green-100 !text-green-800" : ""}`}>{on ? `Aktif, skor ${score}+` : "Mati"}</span>
        </h2>
        <p className="mt-1 text-sm text-[var(--ink-2)]">
          Video yang lolos cek Tari dengan skor setinggi ini langsung diproduksi, tanpa menunggu klik Anda.
          Video yang perlu izin biaya tetap menunggu.
        </p>
        <p className="mt-1 text-xs text-[var(--ink-3)]">
          {autoCount ? `${autoCount} video lolos otomatis bulan ini.` : on ? "Belum ada video yang lolos otomatis bulan ini." : "Nyalakan supaya video bagus tidak menumpuk di Tunggu keputusan."}
        </p>
      </div>
      {canEdit ? (
        <form action={setAutoApprove.bind(null, slug)} className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center lg:justify-end">
          <fieldset className="grid grid-cols-2 gap-1.5 sm:flex sm:flex-wrap">
            <legend className="sr-only">Ambang skor lolos otomatis</legend>
            {levels.map((l) => (
              <label key={l.value} title={l.hint}
                className="cursor-pointer rounded-full border border-[var(--brand-line)] bg-white px-3.5 py-2 text-center text-sm text-[var(--ink-2)] hover:border-[var(--brand)] has-[:checked]:border-[var(--brand)] has-[:checked]:bg-[var(--brand)] has-[:checked]:text-white has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--brand)] has-[:focus-visible]:ring-offset-2">
                <input type="radio" name="score" value={l.value} defaultChecked={l.value === current} className="sr-only" />
                {l.label}
              </label>
            ))}
          </fieldset>
          <button className="btn whitespace-nowrap">Simpan</button>
        </form>
      ) : (
        <p className="text-xs text-[var(--ink-3)] lg:ml-auto">Diatur oleh owner atau admin.</p>
      )}
    </section>
  );
}
