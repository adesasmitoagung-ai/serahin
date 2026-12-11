import { requireTenant } from "@/lib/tenant";
import { runBookResearch, submitConversation, submitViral } from "../actions";

export default async function Riset({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { supabase, tenant } = await requireTenant(slug);
  const { data: signals } = await supabase.from("signals").select("id, source_type, title, used_count, payload, created_at")
    .eq("tenant_id", tenant.id).order("created_at", { ascending: false }).limit(60);
  const by = (t: string) => (signals ?? []).filter((s) => s.source_type === t).length;
  return (
    <>
      <h1 className="text-xl font-semibold">Riset · 3 sumber konten</h1>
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
