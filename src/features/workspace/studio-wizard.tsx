"use client";
import { useActionState, useEffect, useState } from "react";
import { ANGLE_SETS, PRODUCT_TYPES, TONES, type ProductType } from "@/lib/studio/presets";

type State = { ok: boolean; msg?: string; at?: number };
export type WizardMode = { id: string; label: string; hint: string; agents: string; on: boolean; soon: boolean; blockedWhy?: string };
export type WizardPhoto = { id: string; title: string; kind: string; kindLabel: string; view: string | null };
type Opt = { id: string; label: string; hint?: string };

const STEPS = ["Jenis video", "Bahan", "Gaya & narator", "Angle konten", "Racik!"];
const PLATFORMS: Opt[] = [{ id: "tiktok", label: "TikTok" }, { id: "instagram", label: "Instagram" }, { id: "facebook", label: "Facebook" }, { id: "youtube", label: "YouTube Shorts" }];
const DURATIONS = [15, 30, 45, 60];
const scenes = (s: number) => Math.max(2, Math.round(s / 7.5));
/** Sama dengan creditEstimate di worker. */
const creditsFor = (mode: string, s: number) => (mode === "naskah" ? 0 : scenes(s) * (mode === "foto" ? 5 : 35));
const label = (list: Opt[], id: string) => list.find((x) => x.id === id)?.label ?? "—";

/**
 * Wizard Racik Video 5 langkah + panel ringkasan video yang ikut berubah.
 * Langkah Angle konten menyesuaikan jenis produk (barang/buku); pilihan terakhir diingat per browser.
 * Semua input ada dalam satu form (langkah lain hanya disembunyikan), jadi data tidak hilang saat pindah langkah.
 */
export function StudioWizard({ action, modes, goals, docs, photos, characters, cap, initialMode, libraryHref, charactersHref, rememberKey, goodsLabel, defaultProduct = "barang", initialBrief, initialDuration }: {
  action: (prev: State, fd: FormData) => Promise<State>;
  modes: WizardMode[];
  goals: Opt[];
  docs: Opt[];
  photos: WizardPhoto[];
  characters: Opt[];
  cap: number;
  initialMode?: string;
  libraryHref: string;
  charactersHref: string;
  /** Kunci penyimpanan pilihan jenis produk (per tenant). */
  rememberKey?: string;
  /** Nama produk fisik tenant (branding.product_label), menggantikan "Barang". */
  goodsLabel?: string;
  /** Pilihan awal bila belum pernah memilih (tenant buku: "buku"). */
  defaultProduct?: ProductType;
  /** Arahan awal (mis. konsep + hook dari paket Ide konten). */
  initialBrief?: string;
  /** Durasi awal dalam detik bila cocok dengan pilihan durasi. */
  initialDuration?: number;
}) {
  const products = PRODUCT_TYPES.map((p) => p.id === "barang" && goodsLabel ? { ...p, label: goodsLabel, hint: `${goodsLabel} dan produk fisik lain` } : p);
  const [state, formAction, pending] = useActionState(action, { ok: false });
  const firstOn = modes.find((m) => m.on && m.id === initialMode)?.id ?? modes.find((m) => m.on)?.id ?? "";
  // Datang dari etalase dengan jenis yang sudah dipilih: langsung ke langkah Bahan.
  const [step, setStep] = useState(initialMode && firstOn === initialMode ? 1 : 0);
  const startDuration = initialDuration && DURATIONS.includes(initialDuration) ? initialDuration : 30;
  const [v, setV] = useState({
    mode: firstOn, goal: goals[0]?.id ?? "", duration: startDuration, platforms: ["tiktok", "instagram"], character: "",
    photos: [] as string[], docs: [] as string[], product: defaultProduct,
    strategy: ANGLE_SETS[defaultProduct].strategies[0].id, hook: ANGLE_SETS[defaultProduct].hooks[0].id, pattern: ANGLE_SETS[defaultProduct].patterns[0].id, tone: TONES[0].id, cta: "",
  });
  const set = ANGLE_SETS[v.product];
  // Jenis produk terakhir yang dipilih di workspace ini (mis. penerbit selalu Buku).
  useEffect(() => {
    if (!rememberKey) return;
    const saved = window.localStorage.getItem(rememberKey);
    if (saved === "buku" || saved === "barang") setProduct(saved);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rememberKey]);
  function setProduct(p: ProductType) {
    const n = ANGLE_SETS[p];
    setV((o) => ({ ...o, product: p, strategy: n.strategies[0].id, hook: n.hooks[0].id, pattern: n.patterns[0].id }));
    if (rememberKey) window.localStorage.setItem(rememberKey, p);
  }
  const sync = (form: HTMLFormElement) => {
    const fd = new FormData(form);
    const g = (k: string) => String(fd.get(k) ?? "");
    // Ganti jenis produk ditangani setProduct (daftar angle berganti dan kembali ke pilihan pertama).
    if (g("product") && g("product") !== v.product) return setProduct(g("product") === "buku" ? "buku" : "barang");
    setV({ product: v.product,
      mode: g("mode"), goal: g("goal"), duration: Number(g("duration") || 30), platforms: fd.getAll("platform").map(String),
      character: g("character"), photos: fd.getAll("photo").map(String), docs: fd.getAll("doc").map(String),
      strategy: g("strategy"), hook: g("hook"), pattern: g("pattern"), tone: g("tone"), cta: g("cta"),
    });
  };
  const mode = modes.find((m) => m.id === v.mode);
  const credits = creditsFor(v.mode, v.duration);
  const sourceOk = v.mode !== "foto" || v.photos.length > 0;
  const canNext = step === 0 ? !!mode?.on : step === 1 ? sourceOk : step === 2 ? v.platforms.length > 0 : true;
  const card = "rounded-xl border border-[var(--brand-line)] p-3 text-sm has-[:checked]:border-[var(--brand)] has-[:checked]:bg-[var(--brand-soft)]";

  if (!firstOn) return null;
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
      <form action={formAction} onChange={(e) => sync(e.currentTarget)} className="card space-y-5">
        <ol className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" aria-label="Langkah">
          {STEPS.map((s, i) => (
            <li key={s}>
              <button type="button" onClick={() => i <= step || canNext ? setStep(i) : null} disabled={i > step + 1 || (i > step && !canNext)}
                className={`flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full border px-3 py-1.5 text-sm ${i === step ? "border-[var(--brand)] font-semibold text-[var(--brand)]" : "border-[var(--brand-line)] text-[var(--ink-2)]"} disabled:opacity-50`}>
                <span className={`grid h-6 w-6 place-items-center rounded-full text-xs ${i === step ? "bg-[var(--brand)] text-white" : "bg-[var(--ground)]"}`}>{i + 1}</span>{s}
              </button>
            </li>
          ))}
        </ol>

        {/* 1. Mode & Agent */}
        <section className={step === 0 ? "space-y-4" : "hidden"}>
          <div><div className="eyebrow">Langkah 1</div><h2 className="text-lg font-semibold">Video seperti apa hari ini?</h2></div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {modes.map((m) => (
              <label key={m.id} className={`${card} flex flex-col gap-1 ${m.on ? "cursor-pointer" : "opacity-50"}`}>
                <input type="radio" name="mode" value={m.id} defaultChecked={m.id === firstOn} disabled={!m.on} className="sr-only" />
                <span className="text-xs font-semibold text-[var(--brand)]">{m.agents}</span>
                <span className="font-semibold">{m.label}{m.soon && <span className="badge ml-2">Segera</span>}</span>
                <span className="text-xs text-[var(--ink-3)]">{m.blockedWhy ?? m.hint}</span>
              </label>
            ))}
          </div>
          <fieldset>
            <legend className="text-sm font-medium">Tujuan video</legend>
            <div className="mt-2 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
              {goals.map((g, i) => (
                <label key={g.id} className={`${card} cursor-pointer`}>
                  <input type="radio" name="goal" value={g.id} defaultChecked={i === 0} className="sr-only" />
                  <b>{g.label}</b><br /><span className="text-xs text-[var(--ink-3)]">{g.hint}</span>
                </label>
              ))}
            </div>
          </fieldset>
        </section>

        {/* 2. Sumber */}
        <section className={step === 1 ? "space-y-4" : "hidden"}>
          <div><div className="eyebrow">Langkah 2</div><h2 className="text-lg font-semibold">Siapkan bahannya</h2>
            <p className="text-sm text-[var(--ink-3)]">Fakta hanya diambil dari dokumen bisnis Anda sendiri.</p></div>
          <div className={v.mode === "foto" ? "space-y-2" : "hidden"}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-sm font-medium">Pilih foto (1–10, urutan = urutan scene) · {v.photos.length} dipilih</span>
              <a href={libraryHref} className="text-xs text-[var(--brand)] underline">+ Unggah di Perpustakaan aset</a>
            </div>
            {!photos.length ? <p className="text-sm text-[var(--ink-3)]">Belum ada foto. Unggah dulu di Perpustakaan aset (gratis).</p> : (
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 xl:grid-cols-6">
                {photos.map((p) => (
                  <label key={p.id} className="relative cursor-pointer rounded-lg border-2 border-transparent p-0.5 has-[:checked]:border-[var(--brand)]">
                    <input type="checkbox" name="photo" value={p.id} className="absolute left-2 top-2" />
                    {p.view
                      // eslint-disable-next-line @next/next/no-img-element
                      ? <img src={p.view} alt={p.title} className="aspect-[3/4] w-full rounded-md object-cover" loading="lazy" />
                      : <div className="aspect-[3/4] w-full rounded-md bg-[var(--ground)]" />}
                    <span className="mt-1 block truncate text-xs">{p.title}</span>
                    <span className="block text-xs text-[var(--ink-3)]">{p.kindLabel}</span>
                  </label>
                ))}
              </div>
            )}
          </div>
          <fieldset>
            <legend className="text-sm font-medium">Dokumen yang dipakai (kosongkan = semua dokumen siap)</legend>
            <div className="mt-2 grid gap-1 sm:grid-cols-2">
              {docs.map((d) => (
                <label key={d.id} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="doc" value={d.id} />
                  <span className="truncate">{d.label} <span className="text-xs text-[var(--ink-3)]">({d.hint})</span></span>
                </label>
              ))}
            </div>
          </fieldset>
        </section>

        {/* 3. Konten & Model */}
        <section className={step === 2 ? "space-y-4" : "hidden"}>
          <div><div className="eyebrow">Langkah 3</div><h2 className="text-lg font-semibold">Atur gaya dan siapa yang bercerita</h2></div>
          <fieldset>
            <legend className="text-sm font-medium">Durasi (9:16)</legend>
            <div className="mt-2 grid gap-2 sm:grid-cols-4">
              {DURATIONS.map((s) => (
                <label key={s} className={`${card} cursor-pointer`}>
                  <input type="radio" name="duration" value={s} defaultChecked={s === startDuration} className="sr-only" />
                  <b>{s === 60 ? "1 menit" : `${s} detik`}</b><br />
                  <span className="text-xs text-[var(--ink-3)]">{scenes(s)} scene · ≈ {creditsFor(v.mode, s)} kredit{creditsFor(v.mode, s) > cap ? " · perlu izin" : ""}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="text-sm font-medium">Platform</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {PLATFORMS.map((p) => (
                <label key={p.id} className={`${card} cursor-pointer !rounded-full !px-4 !py-2`}>
                  <input type="checkbox" name="platform" value={p.id} defaultChecked={p.id === "tiktok" || p.id === "instagram"} className="sr-only" />{p.label}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium"><span className="flex justify-between gap-2">Karakter / narator <a href={charactersHref} className="text-xs font-normal text-[var(--brand)] underline">+ Kelola karakter</a></span>
              <select name="character" className="input" defaultValue="">
                <option value="">Tanpa karakter khusus</option>
                {characters.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
            </label>
            <label className="text-sm font-medium">Gaya bicara
              <select name="tone" className="input" defaultValue={TONES[0].id}>
                {TONES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
              </select>
            </label>
          </div>
        </section>

        {/* 4. Angle konten */}
        <section className={step === 3 ? "space-y-4" : "hidden"}>
          <div><div className="eyebrow">Langkah 4</div><h2 className="text-lg font-semibold">Pilih angle kontennya</h2>
            <p className="text-sm text-[var(--ink-3)]">Dari sudut mana produk Anda diceritakan. Pilihan menyesuaikan jenis produk.</p></div>
          <fieldset>
            <legend className="text-sm font-medium">Produk yang dijual</legend>
            <div className="mt-2 inline-flex rounded-full border border-[var(--brand-line)] bg-white p-1">
              {products.map((p) => (
                <label key={p.id} title={p.hint}
                  className="cursor-pointer rounded-full px-4 py-1.5 text-sm text-[var(--ink-2)] has-[:checked]:bg-[var(--brand)] has-[:checked]:text-white has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--brand)]">
                  <input type="radio" name="product" value={p.id} checked={v.product === p.id} onChange={() => setProduct(p.id)} className="sr-only" />
                  {p.label}
                </label>
              ))}
            </div>
            <p className="mt-1 text-xs text-[var(--ink-3)]">{products.find((p) => p.id === v.product)?.hint}</p>
          </fieldset>
          <fieldset key={`s-${v.product}`}>
            <legend className="text-sm font-medium">Angle video</legend>
            <div className="mt-2 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
              {set.strategies.map((s, i) => (
                <label key={s.id} className={`${card} cursor-pointer`}>
                  <input type="radio" name="strategy" value={s.id} defaultChecked={i === 0} className="sr-only" />
                  <b>{s.label}</b><br /><span className="text-xs text-[var(--ink-3)]">{s.hint}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset key={`h-${v.product}`}>
            <legend className="text-sm font-medium">Tipe hook (3 detik pertama)</legend>
            <div className={`mt-2 grid gap-2 sm:grid-cols-2 ${set.hooks.length > 3 ? "xl:grid-cols-4" : "sm:grid-cols-3"}`}>
              {set.hooks.map((h, i) => (
                <label key={h.id} className={`${card} cursor-pointer`}>
                  <input type="radio" name="hook" value={h.id} defaultChecked={i === 0} className="sr-only" />
                  <b>{h.label}</b><br /><span className="text-xs text-[var(--ink-3)]">{h.hint}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset key={`p-${v.product}`}>
            <legend className="text-sm font-medium">Pola potongan</legend>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {set.patterns.map((p, i) => (
                <label key={p.id} className={`${card} cursor-pointer`}>
                  <input type="radio" name="pattern" value={p.id} defaultChecked={i === 0} className="sr-only" />
                  <b>{p.label}</b><br /><span className="text-xs text-[var(--ink-3)]">{p.hint}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <label className="block text-sm font-medium">CTA penutup (opsional)
            <input name="cta" maxLength={120} className="input" placeholder={v.product === "buku" ? "Contoh: Pesan bukunya lewat link di bio!" : "Contoh: Klik keranjang kuning sekarang!"} />
          </label>
        </section>

        {/* 5. Review & Generate */}
        <section className={step === 4 ? "space-y-4" : "hidden"}>
          <div><div className="eyebrow">Langkah 5</div><h2 className="text-lg font-semibold">Cek sekali lagi, lalu racik</h2>
            <p className="text-sm text-[var(--ink-3)]">Arif menyiapkan 3 ide judul dari angle pilihan Anda → Anda pilih satu → Sekar menulis naskah per scene → Tari cek Aturan klaim → video siap Anda pilih.</p></div>
          <label className="block text-sm font-medium">Arahan tambahan (opsional)
            <textarea name="brief" rows={initialBrief ? 5 : 3} maxLength={600} defaultValue={initialBrief} className="input" placeholder="Contoh: fokus ke varian baru, untuk ibu muda" />
          </label>
          {credits > cap && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Perkiraan {credits} kredit melebihi batas per video ({cap} kredit). Video akan menunggu izin pemilik atau admin sebelum dirender.</p>}
        </section>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--brand-line)] pt-4">
          <button type="button" className="btn-ghost" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}>← Kembali</button>
          {state.msg && <span key={state.at} role="status" className={`feed-in text-sm ${state.ok ? "text-green-700" : "text-red-700"}`}>{state.ok ? "✓ " : ""}{state.msg}</span>}
          {step < STEPS.length - 1
            ? <button key="next" type="button" className="btn" disabled={!canNext} onClick={() => setStep((s) => s + 1)}>Lanjut →</button>
            : <button key="submit" type="submit" className="btn" disabled={pending || !sourceOk}>{pending ? "Mengirim…" : "Racik sekarang: minta 3 ide judul"}</button>}
        </div>
      </form>

      <aside className="card h-fit space-y-3 lg:sticky lg:top-4">
        <div className="eyebrow">Ringkasan video Anda</div>
        <dl className="grid grid-cols-[90px_1fr] gap-x-3 gap-y-2 text-sm">
          <dt className="text-[var(--ink-3)]">Mode</dt><dd className="font-medium">{mode?.label ?? "—"}</dd>
          <dt className="text-[var(--ink-3)]">Agent</dt><dd>{mode?.agents ?? "—"}</dd>
          <dt className="text-[var(--ink-3)]">Tujuan</dt><dd>{label(goals, v.goal)}</dd>
          <dt className="text-[var(--ink-3)]">Sumber</dt><dd>{v.mode === "foto" ? `${v.photos.length} foto · ` : ""}{v.docs.length ? `${v.docs.length} dokumen KB` : "Semua dokumen KB"}</dd>
          <dt className="text-[var(--ink-3)]">Durasi</dt><dd>{v.duration} detik · {scenes(v.duration)} scene · 9:16</dd>
          <dt className="text-[var(--ink-3)]">Platform</dt><dd>{v.platforms.map((p) => label(PLATFORMS, p)).join(", ") || "—"}</dd>
          <dt className="text-[var(--ink-3)]">Narator</dt><dd>{v.character ? label(characters, v.character) : "Tanpa karakter khusus"}</dd>
          <dt className="text-[var(--ink-3)]">Gaya</dt><dd>{label(TONES, v.tone)}</dd>
          <dt className="text-[var(--ink-3)]">Produk</dt><dd>{label(products, v.product)}</dd>
          <dt className="text-[var(--ink-3)]">Angle</dt><dd>{label(set.strategies, v.strategy)}</dd>
          <dt className="text-[var(--ink-3)]">Hook</dt><dd>{label(set.hooks, v.hook)}</dd>
          <dt className="text-[var(--ink-3)]">Pola</dt><dd>{label(set.patterns, v.pattern)}</dd>
          <dt className="text-[var(--ink-3)]">CTA</dt><dd>{v.cta || "Dibuat agent"}</dd>
          <dt className="text-[var(--ink-3)]">Naskah</dt><dd>Dibuat agent dari KB</dd>
        </dl>
        <div className="rounded-xl bg-[var(--ground)] p-3 text-sm">
          <div>Perkiraan biaya: <b className="tabular-nums">{credits} kredit</b></div>
          <p className="mt-1 text-xs text-[var(--ink-3)]">
            {v.mode === "naskah" ? "Naskah saja: hanya kredit teks, tanpa render." : v.mode === "foto" ? "Foto asli + suara narator; tanpa gambar AI." : "Gambar AI + suara narator per scene."}
            {" "}Batas {cap} kredit/video; di atas itu perlu izin.
          </p>
        </div>
      </aside>
    </div>
  );
}
