import { requireTenant } from "@/lib/tenant";
import { runAutoResearch, runBookResearch, submitConversation, submitViral } from "../actions";

export default async function Riset({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { supabase, tenant } = await requireTenant(slug);
  const { data: signals } = await supabase.from("signals").select("id, source_type, title, used_count, payload, created_at")
    .eq("tenant_id", tenant.id).order("created_at", { ascending: false }).limit(60);
  const monthStart = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" }).slice(0, 8) + "01";
  const [{ data: cfg }, { data: runs }, { data: lastRun }] = await Promise.all([
    supabase.from("tenant_config").select("research").eq("tenant_id", tenant.id).single(),
    supabase.from("agent_runs").select("cost_idr").eq("tenant_id", tenant.id).like("agent", "research:%").gte("created_at", monthStart),
    supabase.from("jobs").select("status, result, last_error, created_at").eq("tenant_id", tenant.id).eq("kind", "research_harvest")
      .order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const last = lastRun?.result as { fetched?: number; outliers?: number; viral_signals?: number; conversation_signals?: number; skipped?: string[] } | null;
  const research = (cfg?.research ?? {}) as { enabled?: boolean; monthly_budget_idr?: number; hashtags?: string[]; keywords?: string[] };
  const spent = (runs ?? []).reduce((a, r) => a + Number(r.cost_idr ?? 0), 0);
  const by = (t: string) => (signals ?? []).filter((s) => s.source_type === t).length;
  return (
    <>
      <h1 className="text-xl font-semibold">Riset · 3 sumber konten</h1>
      <form action={runAutoResearch.bind(null, slug)} className="card flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="h2">Riset otomatis (Apify + YouTube API)</h2>
          <p className="text-sm text-neutral-600">
            Tarik video TikTok/Reels/Shorts untuk {(research.hashtags ?? []).length} hashtag + {(research.keywords ?? []).length} keyword, cari yang performanya jauh di atas akunnya, ekstrak formatnya, lalu baca komentarnya.
          </p>
          <p className="text-xs text-neutral-500">Budget bulan ini: Rp{Math.round(spent).toLocaleString("id-ID")} / Rp{(research.monthly_budget_idr ?? 0).toLocaleString("id-ID")} · hasil di-cache 24 jam · {research.enabled ? "aktif" : "nonaktif (aktifkan di Pengaturan)"}</p>
        </div>
        <button className="btn" disabled={!research.enabled}>Jalankan riset otomatis</button>
        {lastRun && (
          <p className="basis-full text-xs text-neutral-600">
            Terakhir: {new Date(lastRun.created_at).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })} ·{" "}
            {lastRun.status === "failed" ? <span className="text-red-700">gagal: {lastRun.last_error}</span>
              : lastRun.status !== "done" ? "sedang berjalan…"
              : <>{last?.fetched ?? 0} video ditarik, {last?.viral_signals ?? 0} format viral, {last?.conversation_signals ?? 0} insight komentar</>}
            {last?.skipped?.length ? <span className="text-amber-700"> · dilewati: {last.skipped.join(", ")}</span> : null}
          </p>
        )}
      </form>
      <div className="grid gap-4 md:grid-cols-3">
        <form action={runBookResearch.bind(null, slug)} className="card space-y-2">
          <h2 className="h2">1. Topik dari buku ({by("book")})</h2>
          <p className="text-sm text-neutral-600">AI membaca potongan naskah yang paling jarang dipakai, lalu membuat 6–10 topik. Kutipan dicek persis ke naskah.</p>
          <button className="btn">Jalankan riset buku</button>
        </form>
        <form action={submitViral.bind(null, slug)} className="card space-y-2">
          <h2 className="h2">2. Format viral ({by("viral")})</h2>
          <textarea name="notes" required rows={6} className="input" placeholder="Tempel link + hook + ringkasan/transkrip + views vs rata-rata akun. Satu referensi per paragraf." />
          <button className="btn">Ekstrak formula</button>
        </form>
        <form action={submitConversation.bind(null, slug)} className="card space-y-2">
          <h2 className="h2">3. DM & WhatsApp ({by("conversation")})</h2>
          <textarea name="transcript" required rows={6} className="input" placeholder="Tempel chat DM/WA. Nomor & email dihapus otomatis sebelum ke AI." />
          <button className="btn">Ambil insight</button>
        </form>
      </div>
      <section className="card">
        <h2 className="h2">Sinyal terbaru</h2>
        <ul className="mt-2 divide-y divide-neutral-100 text-sm">
          {(signals ?? []).map((s) => (
            <li key={s.id} className="py-2">
              <span className="badge mr-2">{s.source_type}</span>{s.title}
              <span className="ml-2 text-xs text-neutral-500">dipakai {s.used_count}×</span>
              {(s.payload as { quote?: string }).quote && <div className="mt-1 text-xs italic text-neutral-600">“{(s.payload as { quote?: string }).quote}”</div>}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
