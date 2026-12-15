import Link from "next/link";
import type { WorkspaceCtx } from "@/lib/workspace/context";
import { ActionForm } from "@/components/action-form";
import { deleteLibrary, renameLibrary, uploadLibrary } from "@/app/t/[slug]/library-actions";
import { LIBRARY_KINDS, libraryKindLabel } from "@/lib/media/library";
import { listLibrary } from "@/lib/media/library-server";

/** Perpustakaan aset: foto, sampul, logo milik tenant. Satu tampilan untuk semua tenant; isinya hanya milik tenant ini. */
export async function AsetView({ ctx }: { ctx: WorkspaceCtx }) {
  const { slug, base, supabase, tenant, role } = ctx;
  const isAdmin = ["owner", "admin"].includes(role);
  const items = await listLibrary(supabase, tenant.id);

  return (
    <>
      <header>
        <div className="eyebrow">Studio</div>
        <h1 className="text-2xl font-semibold">Perpustakaan aset</h1>
        <p className="mt-1 text-sm text-[var(--ink-3)]">
          Foto asli, sampul, dan logo milik Anda. Dipakai di Buat video → “Dari foto yang diunggah”. Mengunggah tidak memakai kredit.
        </p>
        <div className="mt-2 flex gap-4 text-sm">
          <Link href={`${base}/produksi/buat`} className="text-[var(--brand)] underline">Buat video dari foto →</Link>
          <Link href={`${base}/produksi`} className="text-[var(--brand)] underline">Hasil Studio</Link>
        </div>
      </header>

      <section className="card">
        <h2 className="font-semibold">Unggah foto</h2>
        <ActionForm action={uploadLibrary.bind(null, slug)} submit="Unggah" className="mt-3 space-y-3">
          <input type="file" name="file" accept="image/jpeg,image/png,image/webp" multiple required className="input" />
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm">
              Jenis
              <select name="kind" className="input" defaultValue="foto">
                {LIBRARY_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
              </select>
            </label>
            <label className="text-sm">
              Judul (opsional)
              <input name="title" maxLength={100} className="input" placeholder="Contoh: Sampul buku, Bu Siwi di acara" />
            </label>
          </div>
          <p className="text-xs text-[var(--ink-3)]">JPG, PNG, atau WebP, maksimal 10 MB per foto, 10 foto sekali unggah. Foto tegak (9:16) paling pas untuk video.</p>
        </ActionForm>
      </section>

      <section className="space-y-3">
        <h2 className="font-semibold">Aset tersimpan <span className="text-sm font-normal text-[var(--ink-3)]">({items.length})</span></h2>
        {!items.length ? (
          <p className="card text-sm text-[var(--ink-3)]">Belum ada aset. Unggah foto produk, sampul, atau foto kegiatan Anda di atas.</p>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {items.map((a) => (
              <figure key={a.id} className="card !p-2 space-y-2">
                {a.view
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={a.view} alt={a.title} className="aspect-[3/4] w-full rounded-lg object-cover" loading="lazy" />
                  : <div className="aspect-[3/4] w-full rounded-lg bg-[var(--brand-soft,#eee)]" />}
                <figcaption className="space-y-1">
                  <form action={renameLibrary.bind(null, slug, a.id)} className="flex gap-1">
                    <input name="title" defaultValue={a.title} maxLength={120} className="input !py-1 text-xs" aria-label="Judul aset" />
                    <button className="text-xs text-[var(--brand)]" title="Simpan judul">Simpan</button>
                  </form>
                  <div className="flex items-center justify-between text-xs text-[var(--ink-3)]">
                    <span className="badge">{libraryKindLabel(a.kind)}</span>
                    {isAdmin && (
                      <form action={deleteLibrary.bind(null, slug, a.id)}>
                        <button className="text-red-700 underline">Hapus</button>
                      </form>
                    )}
                  </div>
                </figcaption>
              </figure>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
