import type { WorkspaceCtx } from "@/lib/workspace/context";
import { fmtCredits, researchBudget } from "@/lib/workforce/tenant-capabilities";
import { runAutoResearch, runBookResearch, submitConversation, submitViral } from "@/app/t/[slug]/actions";

const SRC: Record<string, string> = { book: "Dokumen", viral: "Video viral", conversation: "Chat pelanggan" };

export async function RisetView({ ctx }: { ctx: WorkspaceCtx }) {
  const { slug } = ctx;
  const { supabase, tenant } = ctx;
  const { data: signals } = await supabase.from("signals").select("id, source_type, title, used_count, payload, created_at")
    .eq("tenant_id", tenant.id).order("created_at", { ascending: false }).limit(60);
  const [{ data: cfg }, budget, { data: lastRun }] = await Promise.all([
    supabase.from("tenant_config").select("research").eq("tenant_id", tenant.id).single(),
    researchBudget(supabase, tenant.id),
    supabase.from("jobs").select("status, result, last_error, created_at").eq("tenant_id", tenant.id).eq("kind", "research_harvest")
      .order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const last = lastRun?.result as { fetched?: number; outliers?: number; viral_signals?: number; conversation_signals?: number; skipped?: string[] } | null;
  const research = (cfg?.research ?? {}) as { enabled?: boolean; hashtags?: string[]; keywords?: string[] };
  const by = (t: string) => (signals ?? []).filter((s) => s.source_type === t).length;
  return (
    <>
      <header>
        <p className="eyebrow">Riset ide konten</p>
        <h1 className="page-title mt-1">Ide konten yang dicari calon pembeli Anda</h1>
        <p className="page-lead">Laras, Bima, dan Nadia mengumpulkan ide dari tiga tempat: dokumen bisnis Anda, video yang sedang ramai, dan chat pelanggan. Arif memakai ide ini untuk menyusun rencana konten.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <span className="chip">{by("book")} dari dokumen</span><span className="chip">{by("viral")} format viral</span><span className="chip">{by("conversation")} dari chat pelanggan</span>
        </div>
      </header>
      <form action={runAutoResearch.bind(null, slug)} className="card flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="section-title">Pantau video yang sedang ramai</h2>
          <p className="text-sm text-neutral-600">
            Bima mencari video TikTok, Reels, dan Shorts untuk {(research.hashtags ?? []).length} hashtag dan {(research.keywords ?? []).length} kata kunci Anda, memilih yang jauh lebih ramai dari biasanya, mengambil polanya, lalu membaca komentarnya.
          </p>
          <p className="text-xs text-neutral-500">Jatah riset bulan ini: {fmtCredits(budget.used)} dari {fmtCredits(budget.budget)}. {research.enabled ? "Pemantauan aktif." : "Pemantauan belum aktif; hubungi tim serahin untuk menyalakannya."}</p>
        </div>
        <button className="btn" disabled={!research.enabled}>Cari video ramai sekarang</button>
        {lastRun && (
          <p className="basis-full text-xs text-neutral-600">
            Terakhir: {new Date(lastRun.created_at).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })} ·{" "}
            {lastRun.status === "failed" ? <span className="text-red-700">gagal: {lastRun.last_error}</span>
              : lastRun.status !== "done" ? "sedang berjalan…"
              : <>{last?.fetched ?? 0} video diperiksa, {last?.viral_signals ?? 0} format viral, {last?.conversation_signals ?? 0} ide dari komentar</>}
            {last?.skipped?.length ? <span className="text-amber-700"> · dilewati: {last.skipped.join(", ")}</span> : null}
          </p>
        )}
      </form>
      <div className="grid gap-4 md:grid-cols-3">
        <form action={runBookResearch.bind(null, slug)} className="card space-y-2">
          <h2 className="font-semibold">Dari dokumen Anda <span className="font-normal text-[var(--ink-3)]">({by("book")})</span></h2>
          <p className="text-sm text-neutral-600">Laras membaca bagian dokumen yang belum pernah dipakai, lalu membuat 6–10 topik baru. Setiap kutipan dicocokkan kata per kata dengan dokumennya.</p>
          <button className="btn">Cari topik dari dokumen</button>
        </form>
        <form action={submitViral.bind(null, slug)} className="card space-y-2">
          <h2 className="font-semibold">Dari video yang Anda temukan <span className="font-normal text-[var(--ink-3)]">({by("viral")})</span></h2>
          <p className="text-sm text-[var(--ink-2)]">Lihat video bagus di TikTok atau Reels? Tempel di sini. Bima mengambil polanya, tidak menyalin videonya.</p>
          <textarea name="notes" required rows={6} className="input" placeholder={"Link video, kalimat pembuka, dan ringkasan isinya.\nSatu video per paragraf."} />
          <button className="btn">Ambil pola videonya</button>
        </form>
        <form action={submitConversation.bind(null, slug)} className="card space-y-2">
          <h2 className="font-semibold">Dari chat pelanggan <span className="font-normal text-[var(--ink-3)]">({by("conversation")})</span></h2>
          <p className="text-sm text-[var(--ink-2)]">Pertanyaan pelanggan adalah ide konten terbaik. Nadia merangkum pertanyaan dan keberatannya.</p>
          <textarea name="transcript" required rows={6} className="input" placeholder="Tempel chat DM atau WhatsApp. Nomor dan email dihapus otomatis sebelum dibaca AI." />
          <button className="btn">Rangkum chat ini</button>
        </form>
      </div>
      <section className="card">
        <h2 className="section-title">Ide terbaru</h2>
        {!(signals ?? []).length && <p className="mt-1 text-sm text-[var(--ink-3)]">Belum ada ide. Mulai dari salah satu kotak di atas.</p>}
        <ul className="mt-2 divide-y divide-neutral-100 text-sm">
          {(signals ?? []).map((s) => (
            <li key={s.id} className="py-2">
              <span className="badge mr-2">{SRC[s.source_type] ?? s.source_type}</span>{s.title}
              <span className="ml-2 text-xs text-neutral-500">dipakai {s.used_count} kali</span>
              {(s.payload as { quote?: string }).quote && <div className="mt-1 text-xs italic text-neutral-600">“{(s.payload as { quote?: string }).quote}”</div>}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
