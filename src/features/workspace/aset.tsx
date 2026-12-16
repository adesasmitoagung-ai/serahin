import { FilePicker } from "@/components/file-picker";
import Link from "next/link";
import { ImagePlus, Images } from "lucide-react";
import type { WorkspaceCtx } from "@/lib/workspace/context";
import { ProduksiTabs } from "@/features/workspace/produksi-tabs";
import { ActionForm } from "@/components/action-form";
import { AutoRefresh } from "@/components/office";
import { deleteLibrary, generateFromReference, renameLibrary, uploadLibrary } from "@/app/t/[slug]/library-actions";
import { STUDIO_TOOLS, studioModeState } from "@/lib/workspace/features";
import { LIBRARY_KINDS, libraryKindLabel } from "@/lib/media/library";
import { listLibrary } from "@/lib/media/library-server";

/** Batas "gagal hari ini" untuk daftar permintaan gambar. */
const dayAgo = () => new Date(Date.now() - 86_400_000).toISOString();

/** Perpustakaan aset: foto, sampul, logo milik tenant. Satu tampilan untuk semua tenant; isinya hanya milik tenant ini. */
export async function AsetView({ ctx }: { ctx: WorkspaceCtx }) {
  const { slug, base, supabase, tenant, role, features } = ctx;
  const isAdmin = ["owner", "admin"].includes(role);
  const refTool = STUDIO_TOOLS.find((t) => t.id === "gambar_referensi")!;
  const refState = studioModeState(refTool, features);
  const [items, { data: running }] = await Promise.all([
    listLibrary(supabase, tenant.id),
    supabase.from("jobs").select("id, status, payload, created_at, last_error").eq("tenant_id", tenant.id).eq("kind", "library_image")
      .in("status", ["queued", "running"]).order("created_at", { ascending: false }).limit(5),
  ]);
  const making = running ?? [];
  const { data: failedJobs } = await supabase.from("jobs").select("id, payload, last_error, created_at").eq("tenant_id", tenant.id)
    .eq("kind", "library_image").eq("status", "failed").gte("created_at", dayAgo())
    .order("created_at", { ascending: false }).limit(3);

  return (
    <>
      {making.length > 0 && <AutoRefresh every={10000} />}
      <ProduksiTabs ctx={ctx} current="aset" />
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-title">Perpustakaan aset</h1>
          <p className="page-lead">Foto produk, sampul, logo, dan wajah model milik Anda. Dipakai tim untuk video dari foto dan gambar baru. Mengunggah tidak memakai kredit.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {refState !== "off" && <a href="#referensi" className="btn-ghost"><ImagePlus aria-hidden className="h-4 w-4" />Buat gambar dari referensi</a>}
          <Link href={`${base}/produksi/buat?mode=foto`} className="btn"><Images aria-hidden className="h-4 w-4" />Buat video dari foto</Link>
        </div>
      </header>

      <section className="space-y-3">
        <h2 className="section-title">Aset tersimpan <span className="text-sm font-normal text-[var(--ink-3)]">({items.length})</span></h2>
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
                    <span className="flex gap-1">
                      <span className="badge">{libraryKindLabel(a.kind)}</span>
                      {a.source === "ai" && <span className="badge !bg-violet-100 !text-violet-800">AI</span>}
                    </span>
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

      <section className="card">
        <h2 className="font-semibold">Unggah foto</h2>
        <ActionForm action={uploadLibrary.bind(null, slug)} submit="Unggah" className="mt-3 space-y-3">
          <FilePicker name="file" accept="image/jpeg,image/png,image/webp" multiple required label="Pilih foto produk" hint="Boleh beberapa sekaligus. JPG, PNG, atau WebP" />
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

      {refState !== "off" && (
        <section id="referensi" className="card scroll-mt-6">
          <div className="flex flex-wrap items-baseline gap-2">
            <h2 className="font-semibold">Buat gambar dari referensi</h2>
            {refState === "soon" && <span className="badge">Segera</span>}
          </div>
          <p className="mt-1 text-sm text-[var(--ink-3)]">
            Pilih 1–4 foto sebagai acuan (produk, sampul, wajah narator, gaya), tulis arahan, Dimas membuat gambar baru. Hasilnya masuk ke Perpustakaan aset dan bisa dipakai di video dari foto.
          </p>
          {refState === "soon" ? (
            <p className="mt-3 text-sm text-[var(--ink-3)]">Fitur ini segera dibuka untuk workspace Anda.</p>
          ) : !items.length ? (
            <p className="mt-3 text-sm text-[var(--ink-3)]">Unggah minimal satu foto dulu untuk dijadikan referensi.</p>
          ) : (
            <ActionForm action={generateFromReference.bind(null, slug)} submit="Buat gambar" className="mt-3 space-y-4">
              <fieldset>
                <legend className="text-sm font-medium">1. Foto referensi (maks 4)</legend>
                <div className="mt-2 grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-8">
                  {items.slice(0, 40).map((a) => (
                    <label key={a.id} className="relative cursor-pointer rounded-lg border-2 border-transparent p-0.5 has-[:checked]:border-[var(--brand)]">
                      <input type="checkbox" name="ref" value={a.id} className="absolute left-1.5 top-1.5" />
                      {a.view
                        // eslint-disable-next-line @next/next/no-img-element
                        ? <img src={a.view} alt={a.title} className="aspect-square w-full rounded-md object-cover" loading="lazy" />
                        : <div className="aspect-square w-full rounded-md bg-[var(--brand-soft,#eee)]" />}
                      <span className="mt-0.5 block truncate text-xs">{a.title}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <label className="block text-sm font-medium">
                2. Arahan
                <textarea name="prompt" rows={3} maxLength={1000} required minLength={3} className="input"
                  placeholder="Contoh: buku di meja kayu dekat jendela, cahaya pagi hangat, ada secangkir teh, gaya foto lifestyle" />
              </label>
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="text-sm font-medium">
                  3. Rasio
                  <select name="aspect" className="input" defaultValue="4:5">
                    <option value="4:5">4:5 · feed Instagram</option>
                    <option value="9:16">9:16 · Reels/TikTok/Story</option>
                    <option value="1:1">1:1 · persegi</option>
                    <option value="16:9">16:9 · lebar</option>
                  </select>
                </label>
                <label className="text-sm font-medium">
                  Jumlah
                  <select name="count" className="input" defaultValue="1">
                    {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n} gambar · ≈ {n * 30} kredit</option>)}
                  </select>
                </label>
                <label className="text-sm font-medium">
                  Simpan sebagai
                  <select name="kind" className="input" defaultValue="foto">
                    {LIBRARY_KINDS.filter((k) => k.id !== "model").map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
                  </select>
                </label>
              </div>
              <p className="text-xs text-[var(--ink-3)]">≈ 30 kredit per gambar. Jangan memakai foto orang lain tanpa izin; gambar hasil AI diberi tanda “AI” di Perpustakaan.</p>
            </ActionForm>
          )}
          {(making.length > 0 || (failedJobs ?? []).length > 0) && (
            <ul className="mt-4 space-y-2 text-sm">
              {making.map((j) => (
                <li key={j.id} className="flex flex-wrap items-center gap-2">
                  <span className="badge"><span className="dot-work">Dimas sedang membuat</span></span>
                  <span className="truncate">{String((j.payload as { prompt?: string })?.prompt ?? "").slice(0, 90)}</span>
                </li>
              ))}
              {(failedJobs ?? []).map((j) => (
                <li key={j.id} className="flex flex-wrap items-center gap-2 text-red-700">
                  <span className="badge !bg-red-50 !text-red-700">Gagal</span>
                  <span className="truncate">{String((j.payload as { prompt?: string })?.prompt ?? "").slice(0, 60)}</span>
                  <span className="text-xs text-[var(--ink-3)]">Generator gambar belum bisa dipakai. Tim serahin sudah diberi tahu.</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

    </>
  );
}
