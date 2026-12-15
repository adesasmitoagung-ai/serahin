import Link from "next/link";
import type { WorkspaceCtx } from "@/lib/workspace/context";
import { ActionForm } from "@/components/action-form";
import { AutoRefresh } from "@/components/office";
import { allowCost, pickAngle, studioSubmit } from "@/app/t/[slug]/studio-actions";
import { KB_KIND_LABEL, type KbKind } from "@/lib/kb/templates";
import { STUDIO_MODES, studioModeState } from "@/lib/workspace/features";
import { listLibrary } from "@/lib/media/library-server";
import { libraryKindLabel } from "@/lib/media/library";

const GOALS = [
  { id: "jualan", label: "Jualan", hint: "Dorong pembelian, CTA jelas" },
  { id: "awareness", label: "Awareness", hint: "Dikenal dan diingat" },
  { id: "edukasi", label: "Edukasi", hint: "Cara pakai, manfaat, mitos vs fakta" },
  { id: "testimoni", label: "Cerita pengalaman", hint: "Hanya dari bukti yang ada di KB" },
];
const DURATIONS = [15, 30, 45, 60];
const PLATFORMS = [["tiktok", "TikTok"], ["instagram", "Instagram"], ["facebook", "Facebook"], ["youtube", "YouTube Shorts"]];
const STEP: Record<string, string> = {
  idea: "Arif menyiapkan 3 angle…", pilih_angle: "Pilih satu angle", scripting: "Sekar menulis naskah per scene…",
  qc: "Tari memeriksa Aturan klaim…", butuh_izin: "Estimasi kredit di atas batas per video",
};
// Sama dengan creditEstimate di worker: gambar AI + suara = 35/scene; dari foto hanya suara = 5/scene.
const credits = (s: number, perScene = 35) => Math.max(2, Math.round(s / 7.5)) * perScene;
/** Mode yang butuh dokumen Info produk; mode lain cukup satu dokumen KB siap (naskah buku, FAQ, dll). */
const NEEDS_PRODUCT = new Set(["produk", "naskah"]);

type Angle = { title: string; hook: string; why: string };

/** Wizard Studio Video: satu tampilan untuk semua tenant; bahan hanya dari knowledge base tenant ini. */
export async function BuatVideoView({ ctx }: { ctx: WorkspaceCtx }) {
  const { slug, base, supabase, tenant, role, features } = ctx;
  // Cara produksi mengikuti katalog fitur Pusat Kendali: mati = tidak tampil, segera = tampil tanpa bisa dipilih.
  const allModes = STUDIO_MODES.map((m) => ({ ...m, state: studioModeState(m, features) })).filter((m) => m.state !== "off");
  const fotoOn = allModes.some((m) => m.id === "foto" && m.state === "on");
  const isAdmin = ["owner", "admin"].includes(role);
  const [{ data: docs }, { data: chars }, { data: open }, { data: cfg }, { count: ruleCount }] = await Promise.all([
    supabase.from("kb_documents").select("id, title, kind").eq("tenant_id", tenant.id).eq("status", "ready").order("created_at", { ascending: false }),
    supabase.from("studio_characters").select("id, name").eq("tenant_id", tenant.id).eq("active", true).order("name"),
    supabase.from("content_items").select("id, status, hook, goal, source_mode, studio, credit_estimate, qc_score, created_at")
      .eq("tenant_id", tenant.id).eq("format", "video_scenes").in("status", Object.keys(STEP)).order("created_at", { ascending: false }).limit(10),
    supabase.from("tenant_config").select("video_cost_cap").eq("tenant_id", tenant.id).maybeSingle(),
    supabase.from("claim_rules").select("id", { count: "exact", head: true }).eq("tenant_id", tenant.id).eq("active", true),
  ]);
  const list = docs ?? [];
  const hasProduct = list.some((d) => d.kind === "product");
  const photos = fotoOn ? await listLibrary(supabase, tenant.id, 60) : [];
  // Mode tanpa Info produk tidak bisa dipilih; alasannya ditulis di kartu pilihan.
  const modes = allModes.map((m) => ({ ...m, blocked: m.state === "on" && NEEDS_PRODUCT.has(m.id) && !hasProduct }));
  const firstOn = modes.find((m) => m.state === "on" && !m.blocked)?.id;
  const queue = open ?? [];
  const busy = queue.some((q) => ["idea", "scripting", "qc"].includes(q.status));
  const cap = cfg?.video_cost_cap ?? 200;

  return (
    <>
      {busy && <AutoRefresh every={10000} />}
      <header>
        <div className="eyebrow">Studio</div>
        <h1 className="text-2xl font-semibold">Buat video</h1>
        <p className="mt-1 text-sm text-[var(--ink-3)]">
          Tujuan → angle (Arif) → naskah per scene (Sekar) → cek Aturan klaim (Tari) → persetujuan. Semua fakta diambil dari Knowledge base Anda sendiri.
        </p>
        <Link href={`${base}/produksi`} className="mt-2 inline-block text-sm text-[var(--brand)] underline">← Kembali ke hasil Studio</Link>
      </header>

      {!ruleCount && (
        <div className="card border-amber-300 bg-amber-50 text-sm text-amber-900">
          Aturan klaim belum diisi, jadi Tari hanya memeriksa data pribadi. <Link className="underline" href={`${base}/aturan`}>Isi Aturan klaim</Link>.
        </div>
      )}

      {queue.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-semibold">Sedang disiapkan</h2>
          {queue.map((q) => {
            const angles = ((q.studio as { angles?: Angle[] })?.angles ?? []);
            return (
              <article key={q.id} className="card space-y-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className={`badge ${q.status === "pilih_angle" || q.status === "butuh_izin" ? "!bg-amber-100 !text-amber-800" : ""}`}>
                    {["idea", "scripting", "qc"].includes(q.status) ? <span className="dot-work">{STEP[q.status]}</span> : STEP[q.status]}
                  </span>
                  <span className="badge">{(q.studio as { duration?: number })?.duration ?? 30} detik</span>
                  <span className="badge">{STUDIO_MODES.find((m) => m.id === q.source_mode)?.label ?? "Dari produk"}</span>
                </div>
                {q.hook && <p className="font-medium">{q.hook}</p>}
                {q.status === "pilih_angle" && (
                  <div className="grid gap-3 md:grid-cols-3">
                    {angles.map((a, i) => (
                      <form key={i} action={pickAngle.bind(null, slug, q.id, i)} className="flex flex-col gap-2 rounded-xl border border-[var(--brand-line)] p-3">
                        <div className="text-sm font-semibold">{a.title}</div>
                        <p className="text-sm">“{a.hook}”</p>
                        <p className="text-xs text-[var(--ink-3)]">{a.why}</p>
                        <button className="btn mt-auto">Pakai angle ini</button>
                      </form>
                    ))}
                  </div>
                )}
                {q.status === "butuh_izin" && (
                  <div className="flex flex-wrap items-center gap-3 text-sm">
                    <span>Estimasi {q.credit_estimate} kredit, batas per video {cap} kredit.</span>
                    {isAdmin ? (
                      <form action={allowCost.bind(null, slug, q.id)}><button className="btn">Izinkan & kirim ke Persetujuan</button></form>
                    ) : <span className="text-[var(--ink-3)]">Menunggu izin pemilik atau admin.</span>}
                  </div>
                )}
              </article>
            );
          })}
        </section>
      )}

      {!firstOn ? (
        <div className="card text-sm">
          <p className="font-medium">{list.length ? "Isi Info produk dulu." : "Isi Knowledge base dulu."}</p>
          <p className="mt-1 text-[var(--ink-3)]">Studio hanya memakai fakta dari Knowledge base Anda. Isi form Info produk cepat (2 menit), tunggu statusnya “siap”, lalu kembali ke sini.</p>
          <Link href={`${base}/kb`} className="btn mt-3 inline-block">Buka Knowledge base</Link>
        </div>
      ) : (
        <section className="card">
          <h2 className="font-semibold">Video baru</h2>
          <ActionForm action={studioSubmit.bind(null, slug)} submit="Minta 3 angle ke Arif"
            className="mt-3 space-y-5 [&:has(input[name=mode][value=foto]:checked)_[data-foto]]:block">
            <fieldset>
              <legend className="text-sm font-medium">1. Tujuan</legend>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {GOALS.map((g, i) => (
                  <label key={g.id} className="flex cursor-pointer gap-2 rounded-xl border border-[var(--brand-line)] p-3 text-sm">
                    <input type="radio" name="goal" value={g.id} defaultChecked={i === 0} required />
                    <span><b>{g.label}</b><br /><span className="text-xs text-[var(--ink-3)]">{g.hint}</span></span>
                  </label>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend className="text-sm font-medium">2. Sumber</legend>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {modes.map((m) => (
                  <label key={m.id} className={`flex gap-2 rounded-xl border border-[var(--brand-line)] p-3 text-sm has-[:checked]:border-[var(--brand)] ${m.state === "on" && !m.blocked ? "cursor-pointer" : "opacity-50"}`}>
                    <input type="radio" name="mode" value={m.id} defaultChecked={m.id === firstOn} disabled={m.state !== "on" || m.blocked} required />
                    <span>
                      <b>{m.label}</b>{m.state === "soon" && <span className="badge ml-2">Segera</span>}<br />
                      <span className="text-xs text-[var(--ink-3)]">{m.blocked ? "Butuh dokumen Info produk di Knowledge base." : m.hint}</span>
                    </span>
                  </label>
                ))}
              </div>
              {fotoOn && (
                <div data-foto className="mt-3 hidden rounded-xl border border-dashed border-[var(--brand-line)] p-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-sm font-medium">Pilih foto (1–10, urutan = urutan scene)</span>
                    <Link href={`${base}/produksi/aset`} className="text-xs text-[var(--brand)] underline">+ Unggah di Perpustakaan aset</Link>
                  </div>
                  {!photos.length ? (
                    <p className="mt-2 text-sm text-[var(--ink-3)]">Belum ada foto. Unggah dulu di Perpustakaan aset (gratis, tanpa kredit).</p>
                  ) : (
                    <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-6">
                      {photos.map((p) => (
                        <label key={p.id} className="relative cursor-pointer rounded-lg border-2 border-transparent p-0.5 has-[:checked]:border-[var(--brand)]">
                          <input type="checkbox" name="photo" value={p.id} className="absolute left-2 top-2" />
                          {p.view
                            // eslint-disable-next-line @next/next/no-img-element
                            ? <img src={p.view} alt={p.title} className="aspect-[3/4] w-full rounded-md object-cover" loading="lazy" />
                            : <div className="aspect-[3/4] w-full rounded-md bg-[var(--brand-soft,#eee)]" />}
                          <span className="mt-1 block truncate text-[11px]">{p.title}</span>
                          <span className="block text-[10px] text-[var(--ink-3)]">{libraryKindLabel(p.kind)}</span>
                        </label>
                      ))}
                    </div>
                  )}
                  <p className="mt-2 text-xs text-[var(--ink-3)]">Foto tidak diubah AI. Tiap scene memakai satu foto dengan gerak zoom pelan, suara narator, dan teks layar.</p>
                </div>
              )}
              <details className="mt-3">
                <summary className="cursor-pointer text-sm text-[var(--ink-2)]">Batasi ke dokumen tertentu (opsional, default semua dokumen)</summary>
                <div className="mt-2 grid gap-1 sm:grid-cols-2">
                  {list.map((d) => (
                    <label key={d.id} className="flex items-center gap-2 text-sm">
                      <input type="checkbox" name="doc" value={d.id} />
                      <span className="truncate">{d.title} <span className="text-xs text-[var(--ink-3)]">({KB_KIND_LABEL[d.kind as KbKind] ?? d.kind})</span></span>
                    </label>
                  ))}
                </div>
              </details>
            </fieldset>
            <fieldset>
              <legend className="text-sm font-medium">3. Format</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {DURATIONS.map((s) => (
                  <label key={s} className="flex cursor-pointer items-center gap-2 rounded-full border border-[var(--brand-line)] px-4 py-2 text-sm">
                    <input type="radio" name="duration" value={s} defaultChecked={s === 30} />
                    {s === 60 ? "1 menit" : `${s} detik`} <span className="text-xs text-[var(--ink-3)]">≈ {credits(s)} kredit{credits(s) > cap ? " · perlu izin" : ""}{fotoOn ? ` · dari foto ≈ ${credits(s, 5)}` : ""}</span>
                  </label>
                ))}
              </div>
              <div className="mt-3 flex flex-wrap gap-3">
                {PLATFORMS.map(([id, label]) => (
                  <label key={id} className="flex items-center gap-2 text-sm">
                    <input type="checkbox" name="platform" value={id} defaultChecked={id === "tiktok" || id === "instagram"} /> {label}
                  </label>
                ))}
              </div>
              {(chars ?? []).length > 0 && (
                <select name="character" className="input mt-3 max-w-xs" defaultValue="">
                  <option value="">Tanpa karakter khusus</option>
                  {(chars ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              )}
            </fieldset>
            <label className="block text-sm font-medium">
              4. Arahan (opsional)
              <textarea name="brief" rows={3} maxLength={1000} className="input" placeholder="Contoh: fokus ke varian baru, untuk ibu muda, gaya santai" />
            </label>
            <p className="text-xs text-[var(--ink-3)]">
              Kredit render dihitung setelah naskah lolos cek. Mode Naskah saja hanya memakai kredit teks; Dari foto hanya kredit suara. Rasio 9:16.
            </p>
          </ActionForm>
        </section>
      )}
    </>
  );
}
