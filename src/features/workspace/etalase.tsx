import Link from "next/link";
import { Clock, Coins, FileText, Film, ImagePlus, Images, Lock, Sparkles, UserRound, type LucideIcon } from "lucide-react";
import type { WorkspaceCtx } from "@/lib/workspace/context";
import { STUDIO_MODES, STUDIO_TOOLS, studioModeState, type Resolved } from "@/lib/workspace/features";
import { listLibrary } from "@/lib/media/library-server";
import { MEDIA_COLS, resolveMedia, type MediaRow } from "@/lib/media/urls";
import { creditStatus, fmtCredits } from "@/lib/workforce/tenant-capabilities";
import { EMPLOYEES } from "@/lib/workforce/catalog";
import { FaceGrid, PhoneFrame, PhotoStack, ScriptSheet } from "@/components/media-frames";

/** Kredit per satuan, sama dengan worker (creditEstimate) dan halaman Karakter/Perpustakaan aset. */
const PER_SCENE = { produk: 35, foto: 5 } as const;
const PER_IMAGE = 30;

type Card = {
  id: string;
  title: string;
  promise: string;
  gets: string[];
  cost: string;
  team: string[];
  href: string;
  cta: string;
  state: Resolved;
  icon: LucideIcon;
  visual: React.ReactNode;
  /** true = visual memakai bahan atau hasil milik tenant sendiri; false = ilustrasi. */
  own: boolean;
};

const Team = ({ ids }: { ids: string[] }) => (
  <span className="flex items-center gap-2">
    <span className="flex -space-x-1.5">
      {ids.map((id) => {
        const e = EMPLOYEES.find((x) => x.id === id);
        return e ? (
          <span key={id} title={`${e.name}, ${e.role}`} className="grid h-6 w-6 place-items-center rounded-full border-2 border-white text-xs font-bold text-white" style={{ background: e.color }}>{e.name[0]}</span>
        ) : null;
      })}
    </span>
    <span className="text-xs text-[var(--ink-3)]">{ids.map((id) => EMPLOYEES.find((x) => x.id === id)?.name ?? id).join(", ")}</span>
  </span>
);

function CardBody({ c, big = false }: { c: Card; big?: boolean }) {
  const on = c.state === "on";
  return (
    <article className={`relative flex flex-col overflow-hidden rounded-3xl border border-[var(--brand-line)] bg-white ${big ? "md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]" : "lg:grid lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]"}`}>
      <div className={`relative flex items-center justify-center bg-[var(--ground-2)] px-5 pb-5 pt-11 ${big ? "md:py-8" : ""}`}>
        <div className={big ? "w-full max-w-[150px] md:max-w-[200px]" : "w-full max-w-[230px] lg:max-w-[300px]"}>{c.visual}</div>
        <span className="absolute left-3 top-3 rounded-full bg-white/90 px-2.5 py-1 text-xs font-medium text-[var(--ink-2)] shadow-sm">
          {c.own ? "Dari bahan Anda" : "Ilustrasi"}
        </span>
      </div>
      <div className="flex flex-1 flex-col gap-3 p-5">
        <div>
          <h2 className={`flex items-center gap-2.5 ${big ? "text-xl md:text-2xl" : "text-lg"} font-bold leading-snug text-[var(--ink)]`}>
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[var(--brand-soft)] text-[var(--brand)]"><c.icon aria-hidden className="h-[18px] w-[18px]" strokeWidth={1.75} /></span>
            {c.title}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[var(--ink-2)] md:text-[15px]">{c.promise}</p>
        </div>
        <ul className="space-y-1.5 text-sm text-[var(--ink-2)]">
          {c.gets.map((g) => (
            <li key={g} className="flex gap-2"><span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--brand)]" />{g}</li>
          ))}
        </ul>
        <div className="mt-auto space-y-3 pt-2">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[var(--ink-3)]">
            <span className="inline-flex items-center gap-1.5"><Coins aria-hidden className="h-4 w-4" />{c.cost}</span>
          </div>
          <Team ids={c.team} />
          {on
            ? <Link href={c.href} className="btn w-full sm:w-auto">{c.cta}</Link>
            : <span className="btn-ghost w-full cursor-default sm:w-auto" aria-disabled="true"><Lock aria-hidden className="h-4 w-4" />Segera hadir</span>}
        </div>
      </div>
    </article>
  );
}

/**
 * Etalase "Buat konten": semua yang bisa dibuat tim AI tenant, masing-masing dengan contoh visual dari bahan atau hasil
 * tenant sendiri, apa yang didapat, perkiraan kredit, dan satu tombol. Fitur yang belum siap tampil berlabel Segera.
 */
export async function Etalase({ ctx }: { ctx: WorkspaceCtx }) {
  const { base, supabase, tenant, features } = ctx;
  const [library, credit, { data: made }] = await Promise.all([
    listLibrary(supabase, tenant.id, 40),
    creditStatus(supabase, tenant.id),
    supabase.from("content_items").select("id, hook, script, source_mode")
      .eq("tenant_id", tenant.id).eq("format", "video_scenes").in("source_mode", ["produk", "foto", "naskah"])
      .in("status", ["pending_approval", "approved", "producing", "ready", "scheduled", "published"])
      .order("created_at", { ascending: false }).limit(12),
  ]);
  const items = made ?? [];
  const { data: rows } = items.length
    ? await supabase.from("assets").select(MEDIA_COLS).eq("tenant_id", tenant.id).eq("kind", "image").in("content_item_id", items.map((i) => i.id)).order("position")
    : { data: [] };
  const media = await resolveMedia(supabase, (rows ?? []) as MediaRow[]);
  const firstImage = (mode: string) => {
    for (const it of items.filter((i) => i.source_mode === mode)) {
      const m = media.find((x) => x.content_item_id === it.id && x.view);
      if (m) return { src: m.view, hook: it.hook as string | null };
    }
    return null;
  };
  const scriptLines = (() => {
    const it = items.find((i) => (i.script as { scenes?: unknown[] } | null)?.scenes?.length);
    const lines = ((it?.script as { scenes?: { voiceover: string }[] } | null)?.scenes ?? []).map((s) => s.voiceover);
    return lines.length >= 3 ? lines : [];
  })();
  const photos = library.filter((x) => ["produk", "foto", "sampul"].includes(x.kind) && x.view).map((x) => x.view);
  const aiImages = library.filter((x) => x.source === "ai" && x.kind !== "model" && x.view).map((x) => x.view);
  const faces = library.filter((x) => x.kind === "model" && x.view).map((x) => x.view);
  const mode = (id: string) => studioModeState((STUDIO_MODES.find((m) => m.id === id) ?? STUDIO_TOOLS.find((m) => m.id === id))!, features);

  const produk = firstImage("produk");
  const foto = firstImage("foto");
  const cards: Card[] = [
    {
      id: "produk", title: "Video jualan dari info produk", icon: Film, state: mode("produk"),
      promise: "Video 15–60 detik untuk TikTok, Reels, dan Shorts. Tim menulis naskah per scene, membuat gambarnya, dan mengisi suara narator.",
      gets: ["Naskah per scene yang sudah dicek Aturan klaim", "Gambar tiap scene + suara narator", "Caption siap pakai per platform"],
      cost: `±${PER_SCENE.produk} kredit per scene (30 detik ≈ ${PER_SCENE.produk * 4} kredit)`, team: ["arif", "sekar", "tari", "dimas"],
      href: `${base}/produksi/buat?mode=produk`, cta: "Buat video jualan", own: !!produk,
      visual: <PhoneFrame src={produk?.src} alt="Scene pertama video jualan Anda" caption={produk?.hook ?? "Kalimat pembuka 2 detik pertama"} />,
    },
    {
      id: "foto", title: "Video dari foto produk Anda", icon: Images, state: mode("foto"),
      promise: "Foto asli produk Anda digerakkan jadi video dengan suara narator. Produk tampil dari foto Anda sendiri, bukan gambar buatan AI.",
      gets: ["Foto asli dari Perpustakaan aset", "Gerakan kamera halus per foto", "Suara narator + teks layar"],
      cost: `±${PER_SCENE.foto} kredit per scene (30 detik ≈ ${PER_SCENE.foto * 4} kredit)`, team: ["arif", "sekar", "dimas"],
      href: `${base}/produksi/buat?mode=foto`, cta: "Buat video dari foto", own: !!(foto || photos.length),
      visual: (
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
          <PhotoStack srcs={photos.slice(0, 3)} alt="Foto produk Anda" />
          <Sparkles aria-hidden className="h-5 w-5 text-[var(--brand)]" />
          <PhoneFrame src={foto?.src ?? photos[0]} alt="Video dari foto Anda" caption={foto?.hook ?? undefined} />
        </div>
      ),
    },
    {
      id: "gambar_referensi", title: "Gambar baru dari referensi", icon: ImagePlus, state: mode("gambar_referensi"),
      promise: "Pilih foto produk sebagai acuan, tulis suasana yang diinginkan, dan dapatkan foto katalog atau feed baru tanpa sesi foto.",
      gets: ["1–4 gambar per permintaan", "Rasio feed, story, atau persegi", "Langsung masuk Perpustakaan aset"],
      cost: `±${PER_IMAGE} kredit per gambar`, team: ["dimas"],
      href: `${base}/produksi/aset#referensi`, cta: "Buat gambar", own: aiImages.length > 0 || photos.length > 0,
      visual: (
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
          <PhotoStack srcs={photos.slice(0, 1)} alt="Foto acuan Anda" />
          <Sparkles aria-hidden className="h-5 w-5 text-[var(--brand)]" />
          <PhotoStack srcs={aiImages.slice(0, 2)} alt="Gambar baru dari referensi" />
        </div>
      ),
    },
    {
      id: "model_ai", title: "Model AI untuk wajah brand", icon: UserRound, state: mode("model_ai"),
      promise: "Belum punya model? Buat wajah model dengan AI, pilih yang paling cocok dengan brand Anda, lalu simpan sebagai narator video.",
      gets: ["Hingga 4 kandidat wajah sekaligus", "Variasi sudut dari wajah terpilih", "Wajah terpilih disimpan untuk video berikutnya"],
      cost: `±${PER_IMAGE} kredit per kandidat`, team: ["dimas"],
      href: `${base}/produksi/karakter#model`, cta: "Buat model AI", own: faces.length > 0,
      visual: <FaceGrid srcs={faces} />,
    },
    {
      id: "naskah", title: "Naskah saja, rekam sendiri", icon: FileText, state: mode("naskah"),
      promise: "Naskah per scene lengkap dengan teks layar dan caption, untuk Anda rekam sendiri dengan HP.",
      gets: ["Naskah per scene dengan detik", "Teks layar + caption per platform", "Dicek Aturan klaim sebelum dipakai"],
      cost: "Hanya kredit teks, kredit video tidak terpakai", team: ["arif", "sekar", "tari"],
      href: `${base}/produksi/buat?mode=naskah`, cta: "Buat naskah", own: scriptLines.length > 0,
      visual: <ScriptSheet lines={scriptLines} />,
    },
  ].filter((c) => c.state !== "off") as Card[];
  const soon = STUDIO_MODES.filter((m) => ["remake", "gabungan", "model"].includes(m.id)).map((m) => ({ m, s: studioModeState(m, features) }))
    .filter((x) => x.s !== "off" && (x.s === "soon" || !x.m.ready));
  const left = credit.quota != null ? Math.max(0, credit.quota - credit.used) : null;
  const [hero, ...rest] = cards;


  return (
    <section aria-labelledby="etalase-h" className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 id="etalase-h" className="page-title">Mau buat apa hari ini?</h1>
          <p className="page-lead">Pilih jenis konten. Tim AI Anda yang mengerjakan, Anda cukup menyetujui sebelum tayang.</p>
        </div>
        {left != null && (
          <span className="inline-flex items-center gap-2 rounded-full border border-[var(--brand-line)] bg-white px-3 py-1.5 text-sm text-[var(--ink-2)]">
            <Coins aria-hidden className="h-4 w-4 text-[var(--brand)]" />Sisa <b className="tabular-nums text-[var(--ink)]">{fmtCredits(left)}</b> bulan ini
          </span>
        )}
      </div>
      {hero && <CardBody c={hero} big />}
      <div className="grid gap-5 md:grid-cols-2">
        {rest.map((c) => <CardBody key={c.id} c={c} />)}
      </div>
      {soon.length > 0 && (
        <div className="rounded-3xl border border-dashed border-[var(--brand-line)] p-5">
          <h2 className="flex items-center gap-2 text-base font-bold"><Clock aria-hidden className="h-5 w-5 text-[var(--brand)]" />Segera hadir</h2>
          <ul className="mt-3 grid gap-3 md:grid-cols-3">
            {soon.map(({ m }) => (
              <li key={m.id} className="rounded-2xl bg-[var(--ground-2)] p-4">
                <div className="font-semibold">{m.label}</div>
                <p className="mt-1 text-sm text-[var(--ink-2)]">{m.hint}</p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

/**
 * Deret ringkas di Beranda: apa saja yang bisa dibuat tim AI, satu klik ke tiap fitur. Tanpa kueri media supaya Beranda tetap cepat.
 */
export function FiturStrip({ ctx }: { ctx: WorkspaceCtx }) {
  const { base, features } = ctx;
  const st = (id: string) => studioModeState((STUDIO_MODES.find((m) => m.id === id) ?? STUDIO_TOOLS.find((m) => m.id === id))!, features);
  const tiles = [
    { id: "produk", icon: Film, t: "Video jualan", d: "Dari info produk, lengkap suara narator", href: `${base}/produksi/buat?mode=produk` },
    { id: "foto", icon: Images, t: "Video dari foto", d: "Foto asli produk jadi video bergerak", href: `${base}/produksi/buat?mode=foto` },
    { id: "gambar_referensi", icon: ImagePlus, t: "Gambar baru", d: "Foto katalog dari foto acuan", href: `${base}/produksi/aset#referensi` },
    { id: "model_ai", icon: UserRound, t: "Model AI", d: "Wajah tetap untuk narator video", href: `${base}/produksi/karakter#model` },
    { id: "naskah", icon: FileText, t: "Naskah saja", d: "Untuk direkam sendiri", href: `${base}/produksi/buat?mode=naskah` },
  ].map((x) => ({ ...x, s: st(x.id) })).filter((x) => x.s !== "off");
  if (!tiles.length) return null;
  return (
    <section aria-labelledby="fitur-h" className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="fitur-h" className="section-title">Yang bisa dibuat tim Anda</h2>
        <Link href={`${base}/produksi/buat`} className="text-sm font-semibold text-[var(--brand)] hover:underline">Lihat contoh dan biaya</Link>
      </div>
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        {tiles.map((x) => (
          <li key={x.id}>
            {x.s === "on" ? (
              <Link href={x.href} className="flex h-full flex-col gap-2 rounded-2xl border border-[var(--brand-line)] bg-white p-4 transition-colors duration-150 hover:border-[var(--brand)] hover:bg-[var(--brand-soft)]">
                <x.icon aria-hidden className="h-6 w-6 text-[var(--brand)]" strokeWidth={1.75} />
                <span className="font-bold leading-snug">{x.t}</span>
                <span className="text-sm leading-snug text-[var(--ink-2)]">{x.d}</span>
              </Link>
            ) : (
              <div className="flex h-full flex-col gap-2 rounded-2xl border border-dashed border-[var(--brand-line)] p-4 text-[var(--ink-3)]">
                <x.icon aria-hidden className="h-6 w-6" strokeWidth={1.75} />
                <span className="font-bold leading-snug">{x.t}</span>
                <span className="text-sm">Segera hadir</span>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
