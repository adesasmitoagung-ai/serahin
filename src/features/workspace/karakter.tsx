import Link from "next/link";
import type { WorkspaceCtx } from "@/lib/workspace/context";
import { ActionForm } from "@/components/action-form";
import { deleteCharacter, saveCharacter, toggleCharacter } from "@/app/t/[slug]/character-actions";
import { VOICES } from "@/lib/media/tts";

type Char = { id: string; name: string; description: string; voice: string | null; active: boolean };
const voiceLabel = (v: string | null) => VOICES.find((x) => x.id === v)?.label ?? "Suara bawaan";
const IDEAS = [
  "Ibu muda 30-an, berhijab, hangat dan santai, cerita sambil di dapur",
  "Pelatih pria 35 tahun, tegas tapi ramah, berbicara singkat dan memotivasi",
  "Mahasiswi 21 tahun, ceria, gaya ngobrol dengan teman, tanpa memperlihatkan wajah",
];

function Fields({ c }: { c?: Char }) {
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <label className="text-sm font-medium">Nama
        <input name="name" required maxLength={80} defaultValue={c?.name} className="input" placeholder="Contoh: Coach Raka" />
      </label>
      <label className="text-sm font-medium">Suara narator
        <select name="voice" defaultValue={c?.voice ?? ""} className="input">
          <option value="">Suara bawaan platform</option>
          {VOICES.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
        </select>
      </label>
      <label className="text-sm font-medium md:col-span-2">Siapa dia dan bagaimana gayanya
        <textarea name="description" rows={3} maxLength={2000} defaultValue={c?.description} className="input"
          placeholder="Usia, penampilan, gaya bicara, latar tempat. Dipakai Sekar saat menulis naskah." />
      </label>
    </div>
  );
}

/** Karakter & narator Studio: satu halaman untuk semua tenant, datanya milik tenant sendiri (RLS). */
export async function KarakterView({ ctx }: { ctx: WorkspaceCtx }) {
  const { slug, base, supabase, tenant, role } = ctx;
  const canEdit = ["owner", "admin"].includes(role);
  const [{ data }, { data: used }] = await Promise.all([
    supabase.from("studio_characters").select("id, name, description, voice, active").eq("tenant_id", tenant.id).order("active", { ascending: false }).order("name"),
    supabase.from("content_items").select("character_id").eq("tenant_id", tenant.id).not("character_id", "is", null).limit(1000),
  ]);
  const chars = (data ?? []) as Char[];
  const uses = new Map<string, number>();
  for (const u of used ?? []) uses.set(String(u.character_id), (uses.get(String(u.character_id)) ?? 0) + 1);

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="eyebrow">Studio</div>
          <h1 className="text-2xl font-semibold">Karakter & narator</h1>
          <p className="mt-1 max-w-2xl text-sm text-[var(--ink-3)]">
            Wajah dan suara tetap untuk video Anda. Pilih karakter di Racik Video: Sekar menulis naskah dengan gaya karakter itu, dan suaranya dipakai saat video dirender.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={`${base}/produksi`} className="btn-ghost">Ruang Video</Link>
          <Link href={`${base}/produksi/buat`} className="btn">+ Racik video</Link>
        </div>
      </header>

      {canEdit && (
        <section className="card">
          <h2 className="font-semibold">Karakter baru</h2>
          <ActionForm action={saveCharacter.bind(null, slug, null)} submit="Simpan karakter" className="mt-3">
            <Fields />
            <details className="mt-3 text-sm">
              <summary className="cursor-pointer text-[var(--ink-2)]">Butuh ide?</summary>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-[var(--ink-3)]">{IDEAS.map((x) => <li key={x}>{x}</li>)}</ul>
            </details>
          </ActionForm>
        </section>
      )}

      {!chars.length ? (
        <div className="card text-center text-sm text-[var(--ink-3)]">
          Belum ada karakter. {canEdit ? "Buat satu di atas supaya video Anda punya narator yang konsisten." : "Minta pemilik atau admin membuatnya."}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {chars.map((c) => (
            <article key={c.id} className={`card flex flex-col gap-3 ${c.active ? "" : "opacity-60"}`}>
              <div className="flex items-start gap-3">
                <div className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[var(--brand-soft)] text-lg font-semibold text-[var(--brand)]">
                  {c.name.slice(0, 1).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <h2 className="font-semibold leading-snug">{c.name}</h2>
                  <div className="mt-1 flex flex-wrap gap-1.5 text-xs">
                    <span className="badge">🎙 {voiceLabel(c.voice)}</span>
                    <span className={`badge ${c.active ? "!bg-green-100 !text-green-800" : ""}`}>{c.active ? "Aktif" : "Disimpan"}</span>
                    <span className="badge">{uses.get(c.id) ?? 0} video</span>
                  </div>
                </div>
              </div>
              <p className="whitespace-pre-wrap text-sm text-[var(--ink-2)]">{c.description || <span className="text-[var(--ink-3)]">Belum ada deskripsi gaya.</span>}</p>
              {canEdit && (
                <div className="mt-auto space-y-2 border-t border-[var(--brand-line)] pt-3">
                  <details>
                    <summary className="cursor-pointer text-sm font-medium text-[var(--ink-2)]">Ubah</summary>
                    <ActionForm action={saveCharacter.bind(null, slug, c.id)} submit="Simpan perubahan" className="mt-2"><Fields c={c} /></ActionForm>
                  </details>
                  <div className="flex gap-2">
                    <form action={toggleCharacter.bind(null, slug, c.id, !c.active)} className="flex-1">
                      <button className="btn-ghost w-full">{c.active ? "Sembunyikan dari Racik Video" : "Aktifkan lagi"}</button>
                    </form>
                    <form action={deleteCharacter.bind(null, slug, c.id)}><button className="btn-danger">Hapus</button></form>
                  </div>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
      <p className="text-xs text-[var(--ink-3)]">
        Model AI dengan wajah buatan (foto karakter dari AI) menyusul setelah saldo generator gambar tersedia. Untuk sekarang, foto asli bisa diunggah di <Link className="text-[var(--brand)] underline" href={`${base}/produksi/aset`}>Perpustakaan aset</Link>.
      </p>
    </>
  );
}
