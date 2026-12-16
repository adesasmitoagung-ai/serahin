import Link from "next/link";
import type { WorkspaceCtx } from "@/lib/workspace/context";
import { ProduksiTabs } from "@/features/workspace/produksi-tabs";
import { ActionForm } from "@/components/action-form";
import { AutoRefresh } from "@/components/office";
import { deleteCharacter, generateModel, saveCharacter, setCharacterFace, toggleCharacter } from "@/app/t/[slug]/character-actions";
import { deleteLibrary } from "@/app/t/[slug]/library-actions";
import { VOICES } from "@/lib/media/tts";
import { listLibrary } from "@/lib/media/library-server";
import { STUDIO_TOOLS, studioModeState } from "@/lib/workspace/features";

type Char = { id: string; name: string; description: string; voice: string | null; active: boolean; photo_id: string | null };
const voiceLabel = (v: string | null) => VOICES.find((x) => x.id === v)?.label ?? "Suara bawaan";
const dayAgo = () => new Date(Date.now() - 86_400_000).toISOString();
const CREDITS_PER_IMAGE = 30;
const IDEAS = [
  "Ibu muda 30-an, berhijab, hangat dan santai, cerita sambil di dapur",
  "Pelatih pria 35 tahun, tegas tapi ramah, berbicara singkat dan memotivasi",
  "Mahasiswi 21 tahun, ceria, gaya ngobrol dengan teman, tanpa memperlihatkan wajah",
];
/** Variasi sudut untuk kandidat terpilih (wajah dipertahankan, pose berubah). */
const ANGLES = [
  { id: "Close-up wajah, menatap kamera, tersenyum", label: "Close-up wajah" },
  { id: "Setengah badan, memegang produk di depan dada", label: "Memegang produk" },
  { id: "Sudut samping tiga perempat, sedang berbicara", label: "Sudut samping" },
  { id: "Seluruh badan, sedang beraktivitas di rumah", label: "Seluruh badan" },
];
const countOptions = (unit: string) => [1, 2, 3, 4].map((n) => <option key={n} value={n}>{n} {unit} · ≈ {n * CREDITS_PER_IMAGE} kredit</option>);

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
          placeholder="Usia, penampilan, gaya bicara, latar tempat. Dipakai Sekar saat menulis naskah dan Dimas saat membuat wajah AI." />
      </label>
    </div>
  );
}

/** Karakter & Model AI Studio: satu halaman untuk semua tenant, datanya milik tenant sendiri (RLS). */
export async function KarakterView({ ctx }: { ctx: WorkspaceCtx }) {
  const { slug, base, supabase, tenant, role, features } = ctx;
  const canEdit = ["owner", "admin"].includes(role);
  const modelTool = STUDIO_TOOLS.find((t) => t.id === "model_ai")!;
  const modelState = studioModeState(modelTool, features);
  const modelOn = modelState === "on";
  const [{ data }, { data: used }, library, { data: modelMeta }, { data: running }, { data: failed }] = await Promise.all([
    supabase.from("studio_characters").select("id, name, description, voice, active, photo_id").eq("tenant_id", tenant.id)
      .order("active", { ascending: false }).order("name"),
    supabase.from("content_items").select("character_id").eq("tenant_id", tenant.id).not("character_id", "is", null).limit(1000),
    listLibrary(supabase, tenant.id, 120),
    supabase.from("media_library").select("id, meta").eq("tenant_id", tenant.id).eq("kind", "model").limit(200),
    supabase.from("jobs").select("id, payload").eq("tenant_id", tenant.id).eq("kind", "library_image").in("status", ["queued", "running"]).limit(10),
    supabase.from("jobs").select("id, payload, last_error").eq("tenant_id", tenant.id).eq("kind", "library_image").eq("status", "failed")
      .gte("created_at", dayAgo()).order("created_at", { ascending: false }).limit(5),
  ]);
  const chars = (data ?? []) as Char[];
  const uses = new Map<string, number>();
  for (const u of used ?? []) uses.set(String(u.character_id), (uses.get(String(u.character_id)) ?? 0) + 1);
  const byId = new Map(library.map((x) => [x.id, x]));
  const forChar = new Map((modelMeta ?? []).map((m) => [m.id, String((m.meta as { character_id?: string } | null)?.character_id ?? "")]));
  const models = library.filter((x) => x.kind === "model");
  const faces = library.filter((x) => x.kind === "model" || x.kind === "foto");
  const isModelJob = (p: unknown) => (p as { kind?: string } | null)?.kind === "model";
  const making = (running ?? []).filter((j) => isModelJob(j.payload));
  const makingCount = making.reduce((n, j) => n + Number((j.payload as { count?: number }).count ?? 1), 0);
  const failedModel = (failed ?? []).filter((j) => isModelJob(j.payload));
  const nameOf = (id: string) => chars.find((c) => c.id === id)?.name;

  return (
    <>
      {making.length > 0 && <AutoRefresh every={10000} />}
      <ProduksiTabs ctx={ctx} current="karakter" />
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="eyebrow">Hasil produksi</div>
          <h1 className="page-title">Karakter & Model AI</h1>
          <p className="mt-1 max-w-2xl text-sm text-[var(--ink-3)]">
            Wajah dan suara tetap untuk video Anda. Buat model dengan wajah buatan AI, pilih kandidat terbaik, lalu pakai di Racik Video: wajahnya muncul konsisten di gambar tiap scene, suaranya jadi narator.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={`${base}/produksi/buat`} className="btn">+ Racik video</Link>
        </div>
      </header>

      {/* Model AI: buat kandidat wajah */}
      {modelState !== "off" && (
        <section id="model" className="card scroll-mt-6 space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-semibold">Buat model AI</h2>
            <span className="text-xs text-[var(--ink-3)]">≈ {CREDITS_PER_IMAGE} kredit per kandidat · orang buatan AI, bukan orang nyata</span>
          </div>
          {!modelOn ? (
            <p className="rounded-lg bg-[var(--ground)] p-3 text-sm text-[var(--ink-2)]">
              Model AI segera hadir untuk workspace Anda. Tim serahin menyalakannya dari Pusat Kendali setelah generator gambar siap.
            </p>
          ) : !canEdit ? (
            <p className="text-sm text-[var(--ink-3)]">Hanya pemilik atau admin yang bisa membuat model AI.</p>
          ) : (
            <ActionForm action={generateModel.bind(null, slug, null)} submit="Buat kandidat wajah" className="space-y-3">
              <label className="block text-sm font-medium">Gambaran model
                <textarea name="prompt" required minLength={3} maxLength={900} rows={3} className="input"
                  placeholder="Contoh: wanita Indonesia 30–35 tahun, berhijab, wajah natural, tersenyum pede, kaos santai, kamar tidur rapi" />
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-sm font-medium">Jumlah kandidat
                  <select name="count" defaultValue="4" className="input">{countOptions("kandidat")}</select>
                </label>
                <p className="self-end text-xs text-[var(--ink-3)]">Tips: sebut usia, gaya rambut atau hijab, pakaian, ekspresi, dan latar. Hasil masuk ke Kandidat wajah di bawah.</p>
              </div>
            </ActionForm>
          )}
        </section>
      )}

      {/* Kandidat dari AI */}
      {(models.length > 0 || makingCount > 0 || failedModel.length > 0) && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-semibold">Kandidat wajah · pilih yang paling cocok</h2>
            {makingCount > 0 && <span className="dot-work text-sm text-[var(--ink-2)]">Dimas sedang membuat {makingCount} kandidat…</span>}
          </div>
          {failedModel.map((j) => (
            <p key={j.id} className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
              Gagal membuat kandidat: {j.last_error ?? "generator gambar belum siap"}. Coba lagi nanti.
            </p>
          ))}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {models.map((m) => {
              const target = forChar.get(m.id) ?? "";
              const usedBy = chars.filter((c) => c.photo_id === m.id).map((c) => c.name);
              return (
                <article key={m.id} className={`card flex flex-col gap-2 !p-3 ${usedBy.length ? "border-[var(--brand)]" : ""}`}>
                  {m.view
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={m.view} alt={m.title} className="aspect-[4/5] w-full rounded-lg object-cover" loading="lazy" />
                    : <div className="aspect-[4/5] w-full rounded-lg bg-[var(--ground)]" />}
                  <div className="flex flex-wrap gap-1.5 text-xs">
                    <span className="badge">{m.source === "ai" ? "Buatan AI" : "Diunggah"}</span>
                    {usedBy.length > 0 && <span className="badge !bg-green-100 !text-green-800">Wajah {usedBy.join(", ")}</span>}
                    {!usedBy.length && nameOf(target) && <span className="badge">Untuk {nameOf(target)}</span>}
                  </div>
                  <p className="line-clamp-2 text-xs text-[var(--ink-3)]">{m.title}</p>
                  {canEdit && chars.length > 0 && (
                    <form action={setCharacterFace.bind(null, slug)} className="space-y-2">
                      <input type="hidden" name="photo" value={m.id} />
                      <select name="character" defaultValue={target || chars[0].id} className="input !mt-0 text-sm">
                        {chars.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </select>
                      <button className="btn w-full">Jadikan wajah karakter ini</button>
                    </form>
                  )}
                  {canEdit && modelOn && (
                    <details>
                      <summary className="cursor-pointer text-sm font-medium text-[var(--ink-2)]">Variasi sudut</summary>
                      <ActionForm action={generateModel.bind(null, slug, target || null)} submit="Buat variasi" className="mt-2 space-y-2" compact>
                        <input type="hidden" name="ref" value={m.id} />
                        <select name="angle" className="input !mt-0 text-sm">{ANGLES.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</select>
                        <input name="prompt" required maxLength={400} className="input !mt-0 text-sm" defaultValue="Orang yang sama" />
                        <select name="count" defaultValue="2" className="input !mt-0 text-sm">{countOptions("variasi")}</select>
                      </ActionForm>
                    </details>
                  )}
                  {canEdit && (
                    <form action={deleteLibrary.bind(null, slug, m.id)} className="mt-auto">
                      <button className="w-full text-xs text-red-700 underline">Tolak & hapus kandidat</button>
                    </form>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* Karakter */}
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
          {chars.map((c) => {
            const face = c.photo_id ? byId.get(c.photo_id) : undefined;
            return (
              <article key={c.id} className={`card flex flex-col gap-3 ${c.active ? "" : "opacity-60"}`}>
                <div className="flex items-start gap-3">
                  {face?.view
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={face.view} alt={`Wajah ${c.name}`} className="h-16 w-16 shrink-0 rounded-full object-cover" />
                    : <div className="grid h-16 w-16 shrink-0 place-items-center rounded-full bg-[var(--brand-soft)] text-xl font-semibold text-[var(--brand)]">{c.name.slice(0, 1).toUpperCase()}</div>}
                  <div className="min-w-0">
                    <h2 className="font-semibold leading-snug">{c.name}</h2>
                    <div className="mt-1 flex flex-wrap gap-1.5 text-xs">
                      <span className="badge">🎙 {voiceLabel(c.voice)}</span>
                      <span className="badge">{face ? (face.source === "ai" ? "Wajah AI" : "Wajah foto") : "Tanpa wajah"}</span>
                      <span className={`badge ${c.active ? "!bg-green-100 !text-green-800" : ""}`}>{c.active ? "Aktif" : "Disimpan"}</span>
                      <span className="badge">{uses.get(c.id) ?? 0} video</span>
                    </div>
                  </div>
                </div>
                <p className="whitespace-pre-wrap text-sm text-[var(--ink-2)]">{c.description || <span className="text-[var(--ink-3)]">Belum ada deskripsi gaya.</span>}</p>
                {canEdit && (
                  <div className="mt-auto space-y-2 border-t border-[var(--brand-line)] pt-3">
                    {modelOn && (
                      <details>
                        <summary className="cursor-pointer text-sm font-medium text-[var(--brand)]">Buat wajah AI untuk {c.name}</summary>
                        <ActionForm action={generateModel.bind(null, slug, c.id)} submit="Buat kandidat wajah" className="mt-2 space-y-2" compact>
                          <textarea name="prompt" required minLength={3} maxLength={900} rows={3} className="input !mt-0 text-sm" defaultValue={c.description || c.name} />
                          <select name="count" defaultValue="4" className="input !mt-0 text-sm">{countOptions("kandidat")}</select>
                        </ActionForm>
                      </details>
                    )}
                    {faces.length > 0 && (
                      <details>
                        <summary className="cursor-pointer text-sm font-medium text-[var(--ink-2)]">Pilih wajah dari Perpustakaan aset</summary>
                        <form action={setCharacterFace.bind(null, slug)} className="mt-2 space-y-2">
                          <input type="hidden" name="character" value={c.id} />
                          <div className="grid max-h-56 grid-cols-4 gap-1.5 overflow-y-auto">
                            {faces.map((f) => (
                              <label key={f.id} className="cursor-pointer rounded-md border-2 border-transparent p-0.5 has-[:checked]:border-[var(--brand)]">
                                <input type="radio" name="photo" value={f.id} defaultChecked={f.id === c.photo_id} className="sr-only" />
                                {f.view
                                  // eslint-disable-next-line @next/next/no-img-element
                                  ? <img src={f.view} alt={f.title} className="aspect-square w-full rounded object-cover" loading="lazy" />
                                  : <div className="aspect-square rounded bg-[var(--ground)]" />}
                              </label>
                            ))}
                          </div>
                          <button className="btn w-full">Pakai wajah ini</button>
                        </form>
                        {c.photo_id && (
                          <form action={setCharacterFace.bind(null, slug)} className="mt-2">
                            <input type="hidden" name="character" value={c.id} />
                            <button className="btn-ghost w-full">Lepas wajah</button>
                          </form>
                        )}
                      </details>
                    )}
                    <details>
                      <summary className="cursor-pointer text-sm font-medium text-[var(--ink-2)]">Ubah nama, gaya, suara</summary>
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
            );
          })}
        </div>
      )}
      <p className="text-xs text-[var(--ink-3)]">
        Foto model asli juga bisa diunggah di <Link className="text-[var(--brand)] underline" href={`${base}/produksi/aset`}>Perpustakaan aset</Link> dengan jenis &ldquo;Model / wajah&rdquo;, lalu dipilih sebagai wajah karakter. Video dengan model AI tetap berlabel AI saat diunggah ke platform.
      </p>
    </>
  );
}
