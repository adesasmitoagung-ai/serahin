import Link from "next/link";
import { requireTenant } from "@/lib/tenant";
import { ActionForm } from "@/components/action-form";
import { AutoRefresh } from "@/components/office";
import { checkIn, markSigned, walkIn } from "../../launch-actions";

const mask = (p?: string | null) => (p ? p.slice(0, 4) + "••••" + p.slice(-3) : "");

export default async function EventDay({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ q?: string }> }) {
  const { slug } = await params;
  const { q = "" } = await searchParams;
  const { supabase, tenant } = await requireTenant(slug);
  const [list, stock] = await Promise.all([
    supabase.from("contacts").select("id, name, phone, status, queue_no, source").eq("tenant_id", tenant.id).eq("segment", "rsvp")
      .order("queue_no", { ascending: true, nullsFirst: false }).order("name").limit(3000),
    supabase.from("intake_answers").select("answer").eq("tenant_id", tenant.id).eq("question_key", "event_stock").maybeSingle(),
  ]);
  const all = list.data ?? [];
  const queue = all.filter((c) => c.status === "checked_in").sort((x, y) => (x.queue_no ?? 0) - (y.queue_no ?? 0));
  const signed = all.filter((c) => c.status === "signed").length;
  const stockN = Number(stock.data?.answer || 0);
  const term = q.trim().toLowerCase();
  const shown = term ? all.filter((c) => c.name.toLowerCase().includes(term) || (c.phone ?? "").includes(term.replace(/^0/, "62"))) : all.slice(0, 60);
  const now = queue[0];

  return (
    <>
      <AutoRefresh every={10000} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><Link href={`/t/${slug}/launch`} className="text-xs text-[var(--ink-3)]">← Launch & pre-order</Link><h1 className="text-2xl font-semibold">Mode hari-H: check-in & antrian tanda tangan</h1></div>
        <div className="flex gap-2 text-sm">
          <span className="badge">{all.length} terdaftar</span><span className="badge">{queue.length} antre</span><span className="badge">{signed} selesai TTD</span>
          {stockN > 0 && <span className={`badge ${stockN - signed < 10 ? "!bg-red-50 !text-red-700" : ""}`}>stok ±{Math.max(stockN - signed, 0)}</span>}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <section className="card text-center">
          <div className="eyebrow">Sedang dilayani di meja tanda tangan</div>
          {now ? (
            <>
              <div className="mt-2 text-7xl font-bold text-[var(--brand)]">{now.queue_no}</div>
              <div className="mt-1 text-xl font-medium">{now.name}</div>
              <form action={markSigned.bind(null, slug, now.id)} className="mt-4"><button className="btn">Selesai, panggil berikutnya</button></form>
              <div className="mt-5 flex flex-wrap justify-center gap-2 text-sm text-[var(--ink-2)]">
                Berikutnya: {queue.slice(1, 6).map((c) => <span key={c.id} className="badge">{c.queue_no} · {c.name.split(" ")[0]}</span>)}
                {queue.length <= 1 && <span className="text-[var(--ink-3)]">belum ada</span>}
              </div>
            </>
          ) : <p className="mt-6 text-[var(--ink-3)]">Belum ada tamu di antrian. Check-in tamu dari daftar di bawah.</p>}
        </section>

        <section className="card">
          <h2 className="h2">Tamu datang langsung</h2>
          <p className="text-sm text-[var(--ink-3)]">Daftar + nomor antrian dalam satu langkah.</p>
          <ActionForm action={walkIn.bind(null, slug)} submit="Daftarkan & beri nomor" className="mt-3 space-y-3">
            <label className="label">Nama<input name="name" required className="input" /></label>
            <label className="label">WhatsApp (opsional)<input name="phone" type="tel" inputMode="tel" placeholder="08…" className="input" /></label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="wa_optin" className="accent-[var(--brand)]" defaultChecked /> Mau dapat kabar & bab bonus via WhatsApp</label>
          </ActionForm>
        </section>
      </div>

      <section className="card">
        <form className="flex gap-2"><input name="q" defaultValue={q} placeholder="Cari nama atau nomor WA tamu…" className="input !mt-0" /><button className="btn-ghost">Cari</button></form>
        <ul className="mt-3 divide-y divide-[var(--brand-line)]">
          {shown.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-3 py-2.5">
              <div className="min-w-0 flex-1"><div className="font-medium">{c.name}</div><div className="text-xs text-[var(--ink-3)]">{mask(c.phone)} {c.source === "walk_in" ? "· datang langsung" : ""}</div></div>
              {c.status === "signed" ? <span className="badge !bg-green-50 !text-green-800">#{c.queue_no} selesai</span>
                : c.queue_no ? <span className="badge">Antrian #{c.queue_no}</span>
                : <form action={checkIn.bind(null, slug, c.id)}><button className="btn !px-3 !py-1.5 text-xs">Check-in</button></form>}
            </li>))}
          {!shown.length && <li className="py-4 text-sm text-[var(--ink-3)]">{term ? "Tidak ditemukan. Daftarkan sebagai tamu datang langsung." : "Belum ada pendaftar."}</li>}
        </ul>
      </section>
    </>
  );
}
