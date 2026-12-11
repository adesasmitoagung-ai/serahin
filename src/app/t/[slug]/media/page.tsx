import Link from "next/link";
import { requireTenant } from "@/lib/tenant";
import { getPlaybook, fmtDate, rupiah, type Answers } from "@/lib/playbooks";
import { CopyButton } from "@/components/copy-button";
import { PrintButton } from "@/components/print-button";

export default async function Media({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { supabase, tenant, branding } = await requireTenant(slug);
  const pb = getPlaybook();
  const [ans, reviews] = await Promise.all([
    supabase.from("intake_answers").select("question_key, answer").eq("tenant_id", tenant.id),
    supabase.from("contacts").select("id, name, note, rating, quote, review_url").eq("tenant_id", tenant.id).eq("segment", "arc")
      .not("quote", "is", null).order("rating", { ascending: false }).limit(60),
  ]);
  const a: Answers = Object.fromEntries((ans.data ?? []).map((r) => [r.question_key, r.answer]));
  const title = a.book_title || "Judul buku";
  const author = branding.display_name || tenant.name;
  const date = a.event_date || branding.launch_date || "";
  const links = (a.sales_links ?? "").split(/\s+/).filter((l) => /^https?:\/\//.test(l));
  const kitKeys = ["book_synopsis", "author_bio", "book_specs", "press_contact", "event_branch"];
  const missing = pb.questions.filter((q) => kitKeys.includes(q.key) && !a[q.key]?.trim());
  const revs = reviews.data ?? [];
  const avg = revs.length ? (revs.reduce((s, r) => s + (r.rating ?? 0), 0) / revs.length).toFixed(1) : null;

  const release = [
    `SIARAN PERS — ${title}`,
    "",
    `${author} meluncurkan buku "${title}"${date ? ` pada ${fmtDate(date, true)}` : ""}${a.event_branch ? ` di ${a.event_branch}` : ""}${a.event_time ? `, pukul ${a.event_time}` : ""}.`,
    "",
    a.book_synopsis ?? "",
    "",
    a.author_story ? `Tentang kisah di balik buku: ${a.author_story}` : "",
    "",
    a.author_bio ? `Tentang penulis: ${a.author_bio}` : "",
    "",
    links.length ? `Tersedia di: ${links.join(" · ")}` : "",
    a.press_contact ? `Kontak media: ${a.press_contact}` : "",
  ].filter((l, i, arr) => l !== "" || arr[i - 1] !== "").join("\n").trim();

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3 print:hidden">
        <div><div className="eyebrow">Media & komunitas</div><h1 className="text-2xl font-semibold">Media kit & papan ulasan</h1>
          <p className="text-sm text-[var(--ink-3)]">Disusun Citra dari jawaban tim Anda. Kirim ke media, komunitas buku, dan kreator.</p></div>
        <div className="flex gap-2"><CopyButton text={release} label="Salin siaran pers" /><PrintButton /></div>
      </div>
      {missing.length > 0 && (
        <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900 print:hidden">
          Media kit belum lengkap: {missing.map((q) => q.label.toLowerCase()).join(", ")}. <Link href={`/t/${slug}/pertanyaan#penulis`} className="font-medium underline">Lengkapi di Pertanyaan</Link>
        </p>)}

      <article className="card space-y-6 print:border-0 print:shadow-none">
        <header className="flex flex-col gap-5 md:flex-row md:items-center">
          {branding.author_photo_url
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={branding.author_photo_url} alt={author} className="h-32 w-32 rounded-2xl object-cover" />
            : <div className="grid h-32 w-32 place-items-center rounded-2xl bg-[var(--brand-soft)] text-xs text-[var(--ink-3)]">foto penulis</div>}
          <div>
            <div className="eyebrow">Media kit</div>
            <h2 className="text-3xl font-bold tracking-tight">{title}</h2>
            <p className="text-[var(--ink-2)]">oleh {author}</p>
            <div className="mt-2 flex flex-wrap gap-2 text-xs">
              {a.book_formats && <span className="badge">{a.book_formats}</span>}
              {a.book_price && <span className="badge">{rupiah(a.book_price)}</span>}
              {date && <span className="badge">Launch {fmtDate(date, true)}</span>}
              {avg && <span className="badge">★ {avg} dari {revs.length} pembaca awal</span>}
            </div>
          </div>
        </header>
        <section><h3 className="h2">Sinopsis</h3><p className="mt-1 whitespace-pre-line text-sm leading-relaxed">{a.book_synopsis || "—"}</p></section>
        <section className="grid gap-6 md:grid-cols-2">
          <div><h3 className="h2">Tentang penulis</h3><p className="mt-1 whitespace-pre-line text-sm leading-relaxed">{a.author_bio || "—"}</p></div>
          <div><h3 className="h2">Kisah di balik buku</h3><p className="mt-1 whitespace-pre-line text-sm leading-relaxed">{a.author_story || "—"}</p></div>
        </section>
        <section className="grid gap-6 md:grid-cols-3">
          <div><h3 className="h2">Spesifikasi</h3><p className="mt-1 whitespace-pre-line text-sm">{a.book_specs || "—"}</p></div>
          <div><h3 className="h2">Acara launch</h3><p className="mt-1 text-sm">{a.event_branch || "Gramedia"}<br />{date ? fmtDate(date, true) : ""} {a.event_time ?? ""}</p></div>
          <div><h3 className="h2">Kontak media</h3><p className="mt-1 text-sm">{a.press_contact || "—"}</p></div>
        </section>
        {links.length > 0 && <section><h3 className="h2">Tersedia di</h3><ul className="mt-1 text-sm">{links.map((l) => <li key={l}><a href={l} className="text-[var(--brand)] underline">{l}</a></li>)}</ul></section>}
      </article>

      <section className="card">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div><h2 className="h2">Papan ulasan</h2><p className="text-sm text-[var(--ink-3)]">Kutipan dari pembaca awal. Aiza mengubahnya jadi konten bukti sosial setelah Anda setujui.</p></div>
          <Link href={`/t/${slug}/pembaca?s=arc`} className="btn-ghost text-xs print:hidden">Kelola pembaca awal</Link>
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {revs.map((r) => (
            <figure key={r.id} className="rounded-2xl border border-[var(--brand-line)] bg-[var(--ground)] p-4">
              <div className="text-[var(--accent)]" aria-label={`${r.rating} bintang`}>{"★".repeat(r.rating ?? 0)}</div>
              <blockquote className="mt-1 text-sm leading-relaxed">&ldquo;{r.quote}&rdquo;</blockquote>
              <figcaption className="mt-2 text-xs text-[var(--ink-3)]">— {r.name}{r.note ? `, ${r.note}` : ""}{r.review_url ? <> · <a href={r.review_url} target="_blank" rel="noreferrer" className="underline">sumber</a></> : null}</figcaption>
            </figure>))}
          {!revs.length && <p className="text-sm text-[var(--ink-3)]">Belum ada ulasan. Undang pembaca awal di menu Pembaca & penjualan, lalu catat ulasan mereka di sana.</p>}
        </div>
      </section>
    </>
  );
}
