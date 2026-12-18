import Link from "next/link";
import type { WorkspaceCtx } from "@/lib/workspace/context";
import { StudioWizard } from "./studio-wizard";
import { AutoRefresh } from "@/components/office";
import { allowCost, pickAngle, studioSubmit } from "@/app/t/[slug]/studio-actions";
import { KB_KIND_LABEL, type KbKind } from "@/lib/kb/templates";
import { STUDIO_MODES, studioModeState } from "@/lib/workspace/features";
import { listLibrary } from "@/lib/media/library-server";
import { libraryKindLabel } from "@/lib/media/library";
import { Etalase } from "./etalase";
import { ArrowLeft } from "lucide-react";

const GOALS = [
  { id: "jualan", label: "Jualan", hint: "Dorong pembelian, CTA jelas" },
  { id: "awareness", label: "Awareness", hint: "Dikenal dan diingat" },
  { id: "edukasi", label: "Edukasi", hint: "Cara pakai, manfaat, mitos vs fakta" },
  { id: "testimoni", label: "Cerita pengalaman", hint: "Hanya dari bukti yang ada di KB" },
];
/** Agent yang mengerjakan tiap mode (label kartu di langkah 1). */
const AGENTS: Record<string, string> = {
  produk: "Arif, Sekar, Dimas", naskah: "Arif, Sekar", foto: "Arif, Sekar, Dimas", model: "Dimas",
  remake: "Bima, Sekar, Dimas", gabungan: "Bima, Sekar, Dimas", footage: "Dimas", premium: "Dimas",
};
const STEP: Record<string, string> = {
  idea: "Arif menyiapkan 3 angle…", pilih_angle: "Pilih satu angle", scripting: "Sekar menulis naskah per scene…",
  qc: "Tari memeriksa Aturan klaim…", butuh_izin: "Estimasi kredit di atas batas per video",
};

type Angle = { title: string; hook: string; why: string };

/** Wizard Studio Video: satu tampilan untuk semua tenant; bahan hanya dari knowledge base tenant ini. */
/** initialBrief/initialDuration: dikirim dari paket Ide konten ("Kirim ke Studio"), mengisi arahan dan durasi. */
export async function BuatVideoView({ ctx, initialMode, initialBrief, initialDuration }: { ctx: WorkspaceCtx; initialMode?: string; initialBrief?: string; initialDuration?: number }) {
  const { slug, base, supabase, tenant, role, features } = ctx;
  // Cara produksi mengikuti katalog fitur Pusat Kendali: mati = tidak tampil, segera = tampil tanpa bisa dipilih.
  const allModes = STUDIO_MODES.map((m) => ({ ...m, state: studioModeState(m, features) })).filter((m) => m.state !== "off");
  const fotoOn = allModes.some((m) => m.id === "foto" && m.state === "on");
  const isAdmin = ["owner", "admin"].includes(role);
  const [{ data: docs }, { data: chars }, { data: open }, { data: cfg }, { count: ruleCount }] = await Promise.all([
    supabase.from("kb_documents").select("id, title, kind").eq("tenant_id", tenant.id).eq("status", "ready").order("created_at", { ascending: false }),
    supabase.from("studio_characters").select("id, name, photo_id").eq("tenant_id", tenant.id).eq("active", true).order("name"),
    supabase.from("content_items").select("id, status, hook, goal, source_mode, studio, credit_estimate, qc_score, created_at")
      .eq("tenant_id", tenant.id).eq("format", "video_scenes").in("status", Object.keys(STEP)).order("created_at", { ascending: false }).limit(10),
    supabase.from("tenant_config").select("video_cost_cap").eq("tenant_id", tenant.id).maybeSingle(),
    supabase.from("claim_rules").select("id", { count: "exact", head: true }).eq("tenant_id", tenant.id).eq("active", true),
  ]);
  const list = docs ?? [];
  const photos = fotoOn ? await listLibrary(supabase, tenant.id, 60) : [];
  // Cukup satu dokumen siap apa pun (Info produk, naskah buku, FAQ), sama dengan syarat app.studio_submit.
  const modes = allModes.map((m) => ({ ...m, blocked: m.state === "on" && !list.length }));
  const firstOn = modes.some((m) => m.state === "on" && !m.blocked);
  const queue = open ?? [];
  const busy = queue.some((q) => ["idea", "scripting", "qc"].includes(q.status));
  const cap = cfg?.video_cost_cap ?? 200;

  return (
    <>
      {busy && <AutoRefresh every={10000} />}
      {initialMode && (
        <header>
          <Link href={`${base}/produksi/buat`} className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--ink-3)] hover:text-[var(--brand)]"><ArrowLeft aria-hidden className="h-4 w-4" />Semua jenis konten</Link>
          <h1 className="page-title mt-2">{STUDIO_MODES.find((m) => m.id === initialMode)?.label ?? "Racik video"}</h1>
          {initialBrief && <p className="mt-2 rounded-xl bg-[var(--brand-soft)]/60 px-3 py-2 text-sm text-[var(--ink-2)]">Dari paket Ide konten: konsep dan hook sudah diisi di Arahan tambahan (langkah terakhir). Pilih bahan, lalu racik.</p>}
          <p className="page-lead">Siapkan bahan, atur gaya, lalu racik. Arif menyiapkan angle, Sekar menulis naskah per scene, dan Tari mengecek Aturan klaim. Semua fakta diambil dari Info bisnis Anda sendiri.</p>
        </header>
      )}
      {!ruleCount && (
        <div className="card border-amber-300 bg-amber-50 text-sm text-amber-900">
          Aturan klaim belum diisi, jadi Tari hanya memeriksa data pribadi. <Link className="underline" href={`${base}/aturan`}>Isi Aturan klaim</Link>.
        </div>
      )}

      {!initialMode ? <Etalase ctx={ctx} /> : !firstOn ? (
        <div className="card text-sm">
          <p className="font-medium">Isi dokumen bisnis dulu.</p>
          <p className="mt-1 text-[var(--ink-3)]">Tim hanya memakai fakta dari dokumen bisnis Anda. Isi form Info produk cepat (2 menit) atau unggah dokumen seperti naskah buku, tunggu statusnya “siap”, lalu kembali ke sini.</p>
          <Link href={`${base}/kb`} className="btn mt-3 inline-block">Isi dokumen bisnis</Link>
        </div>
      ) : (
        <StudioWizard
          action={studioSubmit.bind(null, slug)}
          modes={modes.map((m) => ({
            id: m.id, label: m.label, hint: m.hint, agents: AGENTS[m.id] ?? "Tim konten",
            on: m.state === "on" && !m.blocked, soon: m.state === "soon",
            blockedWhy: m.blocked ? "Isi dokumen bisnis dulu (2 menit)." : undefined,
          }))}
          goals={GOALS}
          docs={list.map((d) => ({ id: d.id, label: d.title, hint: KB_KIND_LABEL[d.kind as KbKind] ?? d.kind }))}
          photos={photos.map((p) => ({ id: p.id, title: p.title, kind: p.kind, kindLabel: libraryKindLabel(p.kind), view: p.view }))}
          characters={(chars ?? []).map((c) => ({ id: c.id, label: c.photo_id ? `${c.name} · berwajah` : c.name }))}
          cap={cap}
          initialMode={initialMode}
          initialBrief={initialBrief}
          initialDuration={initialDuration}
          libraryHref={`${base}/produksi/aset`}
          charactersHref={`${base}/produksi/karakter`}
          rememberKey={`serahin:produk:${tenant.id}`}
          goodsLabel={ctx.branding.product_label?.trim() || undefined}
          defaultProduct={ctx.branding.business === "buku" ? "buku" : "barang"}
        />
      )}
      {queue.length > 0 && (
        <section className="space-y-3">
          <h2 className="section-title">Sedang disiapkan tim</h2>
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

    </>
  );
}
