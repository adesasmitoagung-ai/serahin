import Link from "next/link";
import { requireAdmin, rupiah } from "@/lib/admin/auth";
import { runQueue, submitVideos } from "./actions";

const PLATFORM: Record<string, string> = { youtube: "YouTube", tiktok: "TikTok", instagram: "Instagram" };
const STATUS: Record<string, { label: string; cls: string }> = {
  queued: { label: "antre", cls: "bg-neutral-100 text-neutral-700" },
  running: { label: "dianalisa…", cls: "bg-amber-100 text-amber-800" },
  done: { label: "selesai", cls: "bg-emerald-100 text-emerald-800" },
  failed: { label: "gagal", cls: "bg-red-100 text-red-700" },
};

export default async function AnalisaVideo({ searchParams }: { searchParams: Promise<{ ok?: string; e?: string }> }) {
  const { ok, e } = await searchParams;
  const { supabase } = await requireAdmin();
  const { data: rows } = await supabase.from("video_analyses")
    .select("id, url, platform, note, status, source, analysis, cost_idr, credits_equiv, error, created_at, video_insights(kind, status)")
    .order("created_at", { ascending: false }).limit(50);
  const list = rows ?? [];
  const done = list.filter((r) => r.status === "done");
  const avg = done.length ? done.reduce((a, r) => a + Number(r.cost_idr ?? 0), 0) / done.length : 0;
  const busy = list.some((r) => r.status === "queued" || r.status === "running");
  const queued = list.filter((r) => r.status === "queued").length;

  return (
    <main className="mx-auto max-w-5xl space-y-5 p-6">
      {busy && <meta httpEquiv="refresh" content="15" />}
      <header>
        <p className="eyebrow">Pusat Kendali serahin</p>
        <h1 className="text-xl font-semibold">Analisa link video</h1>
        <p className="text-sm text-[var(--ink-2)]">
          Tempel link YouTube, TikTok, atau Instagram Reels. AI menonton videonya, lalu memetakan pelajarannya ke empat kebutuhan serahin:
          jualan karyawan AI, layanan, produk digital, dan tambahan knowledge base.
        </p>
      </header>

      {ok && <p className="card border-emerald-200 bg-emerald-50 text-sm text-emerald-800">{ok}</p>}
      {e && <p className="card border-red-200 bg-red-50 text-sm text-red-700">{e}</p>}

      <form action={submitVideos} className="card space-y-3">
        <label className="label" htmlFor="links">Link video (maksimal 5 sekali kirim, satu per baris)</label>
        <textarea id="links" name="links" required rows={4} className="input font-mono text-xs"
          placeholder={"https://www.instagram.com/reel/...\nhttps://www.tiktok.com/@akun/video/...\nhttps://youtu.be/..."} />
        <label className="label" htmlFor="note">Yang ingin dicari dari video ini (opsional)</label>
        <input id="note" name="note" maxLength={1000} className="input" placeholder="mis. cara mereka menjual kelas online, cocok untuk Hazna atau tidak" />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-[var(--ink-3)]">
            Biaya rata-rata per video: {done.length ? `${rupiah(avg)} (dari ${done.length} analisa)` : "sekitar Rp200 sampai Rp500, tergantung panjang video"}.
          </p>
          <button className="btn">Analisa</button>
        </div>
      </form>

      {queued > 0 && (
        <form action={runQueue} className="card flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-[var(--ink-2)]">{queued} video menunggu di antrean.</p>
          <button className="btn">Analisa antrean sekarang</button>
        </form>
      )}

      <section className="card">
        <h2 className="h2">Riwayat</h2>
        {list.length === 0 ? <p className="mt-2 text-sm text-[var(--ink-3)]">Belum ada video yang dianalisa.</p> : (
          <ul className="mt-2 divide-y divide-neutral-100">
            {list.map((r) => {
              const src = (r.source ?? {}) as { title?: string; caption?: string; author?: string };
              const a = r.analysis as { ringkasan?: string } | null;
              const ins = (r.video_insights ?? []) as { kind: string; status: string }[];
              const count = (k: string) => ins.filter((i) => i.kind === k).length;
              const st = STATUS[r.status] ?? STATUS.queued;
              return (
                <li key={r.id} className="py-3 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${st.cls}`}>{st.label}</span>
                    <span className="badge">{PLATFORM[r.platform] ?? r.platform}</span>
                    {r.status === "done"
                      ? <Link href={`/admin/analisa-video/${r.id}`} className="font-medium text-[var(--brand)] hover:underline">{src.title || src.author || r.url}</Link>
                      : <span className="truncate text-[var(--ink-2)]">{src.title || r.url}</span>}
                    <span className="ml-auto text-xs text-[var(--ink-3)]">
                      {new Date(r.created_at).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "medium", timeStyle: "short" })}
                      {Number(r.cost_idr) > 0 && <> · {rupiah(r.cost_idr)} · {r.credits_equiv} kredit</>}
                    </span>
                  </div>
                  {a?.ringkasan && <p className="mt-1 line-clamp-2 text-[var(--ink-2)]">{a.ringkasan}</p>}
                  {r.status === "done" && (
                    <p className="mt-1 text-xs text-[var(--ink-3)]">
                      {count("karyawan_ai")} ide karyawan AI · {count("layanan")} layanan · {count("produk_digital")} produk digital · {count("kb")} bahan KB
                    </p>
                  )}
                  {r.status === "failed" && r.error && <p className="mt-1 text-xs text-red-700">{r.error}</p>}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </main>
  );
}
