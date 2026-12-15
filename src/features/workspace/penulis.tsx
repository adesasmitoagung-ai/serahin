import Link from "next/link";
import type { WorkspaceCtx } from "@/lib/workspace/context";
import { getPlaybook, fmtDate, rupiah, type Answers } from "@/lib/playbooks";
import { CopyButton } from "@/components/copy-button";
import { PrintButton } from "@/components/print-button";
import { ActionForm } from "@/components/action-form";
import { Avatar } from "@/components/office";
import { memberById } from "@/lib/team";
import { addContact, updateContact, runKit } from "@/app/t/[slug]/launch-actions";
import { KitPanel, type KitRow } from "@/components/kit-panel";
import { AutoRefresh } from "@/components/office";

const PR_STATUS = [["new", "Daftar"], ["contacted", "Dihubungi"], ["sent", "Buku/bab dikirim"], ["scheduled", "Dijadwalkan"], ["done", "Tayang"], ["lost", "Tidak lanjut"]] as const;
const CM_STATUS = [["proposed", "Usulan"], ["invited", "Diundang"], ["scheduled", "Terjadwal"], ["done", "Selesai"]] as const;
const PR_TYPE: Record<string, string> = { media: "Media", podcast: "Podcast", creator: "Creator" };
type Row = { id: string; segment: string; name: string; status: string; note: string | null; phone: string | null };

function Chip({ tone, children }: { tone: "g" | "y" | "b"; children: React.ReactNode }) {
  const c = tone === "g" ? "bg-green-50 text-green-800" : tone === "y" ? "bg-amber-50 text-amber-800" : "bg-[var(--brand-soft)] text-[var(--brand-ink)]";
  return <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs ${c}`}>{children}</span>;
}

function Owner({ id, line }: { id: string; line: string }) {
  const m = memberById(id);
  return m ? <div className="mt-1 flex items-center gap-2 text-xs text-[var(--ink-3)]"><Avatar color={m.color} size={20} />{m.name} · {line}</div> : null;
}

function StatusForm({ slug, row, options }: { slug: string; row: Row; options: readonly (readonly [string, string])[] }) {
  return (
    <form action={updateContact.bind(null, slug, row.id)} className="flex items-center gap-1">
      <select name="status" defaultValue={row.status} aria-label={`Status ${row.name}`} className="input !mt-0 !w-auto !py-1 text-xs">
        {options.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
      </select>
      <button className="btn-ghost !px-2 !py-1 text-xs">Ubah</button>
    </form>
  );
}

export async function PenulisView({ ctx }: { ctx: WorkspaceCtx }) {
  const { slug, base } = ctx;
  const { supabase, tenant, branding } = ctx;
  const pb = getPlaybook();
  const [ans, reviews, outreach, stories, kits, busy] = await Promise.all([
    supabase.from("intake_answers").select("question_key, answer").eq("tenant_id", tenant.id),
    supabase.from("contacts").select("id, name, note, rating, quote, review_url").eq("tenant_id", tenant.id).eq("segment", "arc")
      .not("quote", "is", null).order("rating", { ascending: false }).limit(60),
    supabase.from("contacts").select("id, segment, name, status, note, phone").eq("tenant_id", tenant.id)
      .in("segment", ["media", "podcast", "creator", "community"]).order("created_at", { ascending: false }).limit(500),
    supabase.from("content_items").select("status, pillar").eq("tenant_id", tenant.id).ilike("pillar", "%cerita%").limit(500),
    supabase.from("agent_outputs").select("agent, kind, body, created_at").eq("tenant_id", tenant.id).in("agent", ["citra", "wulan"]).order("created_at", { ascending: false }).limit(10),
    supabase.from("jobs").select("kind").eq("tenant_id", tenant.id).in("kind", ["outreach_kit", "community_kit"]).in("status", ["queued", "running"]),
  ]);
  const kit = (x: string) => (kits.data ?? []).find((k) => k.agent === x) as KitRow;
  const isBusy = (k: string) => (busy.data ?? []).some((j) => j.kind === k);
  const out = (outreach.data ?? []) as Row[];
  const pr = out.filter((r) => r.segment !== "community");
  const cm = out.filter((r) => r.segment === "community");
  const storyItems = stories.data ?? [];
  const storyLive = storyItems.filter((i) => ["published", "scheduled", "approved"].includes(i.status)).length;
  const storyProd = storyItems.length - storyLive;
  const interviews = pr.filter((r) => ["scheduled", "done"].includes(r.status)).length;
  const a: Answers = Object.fromEntries((ans.data ?? []).map((r) => [r.question_key, r.answer]));
  const title = a.book_title || "Judul buku";
  const author = branding.display_name || tenant.name;
  const date = a.event_date || branding.launch_date || "";
  const links = (a.sales_links ?? "").split(/\s+/).filter((l) => /^https?:\/\//.test(l));
  const kitKeys = ["book_synopsis", "author_bio", "book_specs", "press_contact", "event_branch"];
  const missing = pb.questions.filter((q) => kitKeys.includes(q.key) && !a[q.key]?.trim());
  const revs = reviews.data ?? [];
  const avg = revs.length ? (revs.reduce((s, r) => s + (r.rating ?? 0), 0) / revs.length).toFixed(1) : null;

  const series: [string, string, "g" | "y" | "b"][] = [
    ["Siapa penulisnya", a.author_bio ? (storyLive ? "Tayang" : "Bahan siap") : "Menunggu bio penulis", a.author_bio ? (storyLive ? "g" : "b") : "y"],
    ["Kenapa buku ini ditulis", a.author_story ? "Bahan siap" : "Menunggu cerita Anda", a.author_story ? "b" : "y"],
    ["Perjalanan menulis", storyProd ? `${storyProd} diproduksi` : a.author_story ? "Siap diproduksi" : "Menunggu cerita Anda", storyProd ? "b" : a.author_story ? "b" : "y"],
    ["Pandangan Anda tentang isu terkini", "Riset Laras & Bima", "b"],
    ["Interview & podcast", interviews ? `${interviews} dijadwalkan` : "Belum ada jadwal", interviews ? "g" : "b"],
  ];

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
        <div><div className="eyebrow">Brand & PR</div><h1 className="text-2xl font-semibold">Membangun sosok di balik brand</h1>
          <p className="text-sm text-[var(--ink-3)]">Tujuannya: saat orang melihat nama {author}, mereka mengenal sosok dan perspektifnya, bukan hanya judul buku.</p></div>
        <div className="flex gap-2"><CopyButton text={release} label="Salin siaran pers" /><PrintButton /></div>
      </div>
      {missing.length > 0 && (
        <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900 print:hidden">
          Media kit belum lengkap: {missing.map((q) => q.label.toLowerCase()).join(", ")}. <Link href={`${base}/pertanyaan#penulis`} className="font-medium underline">Lengkapi di Pertanyaan</Link>
        </p>)}

      <section className="grid gap-4 print:hidden lg:grid-cols-3">
        <div className="card">
          <h2 className="h2">Cerita penulis</h2>
          <Owner id="arif" line="seri author branding" />
          <ul className="mt-3 space-y-2 text-sm">
            {series.map(([t, st, tone]) => <li key={t} className="flex items-center justify-between gap-2"><span>{t}</span><Chip tone={tone}>{st}</Chip></li>)}
          </ul>
          <Link href={`${base}/pertanyaan#penulis`} className="mt-3 inline-block text-xs text-[var(--brand)] underline">Isi bio & kisah di balik buku</Link>
        </div>

        <div className="card">
          <h2 className="h2">Media, podcast & creator</h2>
          <Owner id="citra" line="target 50+ dihubungi di bulan pertama" />
          <div className="mt-3 flex flex-wrap gap-1.5 text-xs">
            {PR_STATUS.slice(0, 5).map(([k, l]) => <span key={k} className="badge">{l}: {pr.filter((r) => r.status === k).length}</span>)}
          </div>
          <div className="mt-2 h-1.5 rounded-full bg-[var(--brand-soft)]"><div className="h-1.5 rounded-full bg-[var(--brand)]" style={{ width: `${Math.min(100, (pr.filter((r) => r.status !== "new").length / 50) * 100)}%` }} /></div>
          <ul className="mt-3 max-h-64 space-y-2 overflow-y-auto text-sm">
            {pr.map((r) => (
              <li key={r.id} className="flex items-center gap-2">
                <div className="min-w-0 flex-1"><div className="truncate">{r.name}</div><div className="text-xs text-[var(--ink-3)]">{PR_TYPE[r.segment]}{r.note ? ` · ${r.note}` : ""}</div></div>
                <StatusForm slug={slug} row={r} options={PR_STATUS} />
              </li>))}
            {!pr.length && <li className="text-[var(--ink-3)]">Belum ada. Tambahkan media, podcast, atau creator yang ingin dihubungi.</li>}
          </ul>
          <details className="mt-3"><summary className="cursor-pointer text-xs font-medium text-[var(--brand)]">+ Tambah media / creator</summary>
            <ActionForm action={addContact.bind(null, slug)} submit="Tambahkan" className="mt-2 space-y-2">
              <select name="segment" defaultValue="creator" className="input" aria-label="Jenis">
                <option value="creator">Creator / bookstagrammer</option><option value="podcast">Podcast</option><option value="media">Media</option>
              </select>
              <input name="name" required placeholder="Nama / akun" className="input" aria-label="Nama" />
              <input name="note" placeholder="Topik, jumlah followers, PIC" className="input" aria-label="Catatan" />
              <input name="phone" type="tel" placeholder="WhatsApp (opsional)" className="input" aria-label="WhatsApp" />
            </ActionForm>
          </details>
        </div>

        <div className="card">
          <h2 className="h2">Komunitas</h2>
          <Owner id="wulan" line="reading circle, Meet the Author, live Q&A" />
          <ul className="mt-3 space-y-2 text-sm">
            {cm.map((r) => (
              <li key={r.id} className="flex items-center gap-2">
                <div className="min-w-0 flex-1"><div className="truncate">{r.name}</div>{r.note && <div className="text-xs text-[var(--ink-3)]">{r.note}</div>}</div>
                <StatusForm slug={slug} row={r} options={CM_STATUS} />
              </li>))}
            {!cm.length && <li className="text-[var(--ink-3)]">Belum ada sesi. Contoh: reading circle pertama, Meet the Author, live Q&A saat launch.</li>}
          </ul>
          <details className="mt-3"><summary className="cursor-pointer text-xs font-medium text-[var(--brand)]">+ Tambah sesi / komunitas</summary>
            <ActionForm action={addContact.bind(null, slug)} submit="Tambahkan" className="mt-2 space-y-2">
              <input type="hidden" name="segment" value="community" />
              <input name="name" required placeholder="Contoh: Reading circle bersama komunitas X" className="input" aria-label="Nama sesi" />
              <input name="note" placeholder="Tanggal, tempat/online, PIC" className="input" aria-label="Catatan" />
            </ActionForm>
          </details>
        </div>
      </section>

      {(busy.data ?? []).length > 0 && <AutoRefresh every={8000} />}
      <div className="grid gap-4 print:hidden xl:grid-cols-2">
        <KitPanel vocab={ctx.vocab} employee="citra" title="Pitch media, podcast & creator" row={kit("citra")} busy={isBusy("outreach_kit")} run={runKit.bind(null, slug, "outreach_kit")}
          empty="Pitch personal untuk tiap kontak di daftar, plus template per jenis dan pesan follow-up. Tambahkan kontak dulu agar pitch-nya personal." />
        <KitPanel vocab={ctx.vocab} employee="wulan" title="Program komunitas" row={kit("wulan")} busy={isBusy("community_kit")} run={runKit.bind(null, slug, "community_kit")}
          empty="Topik reading circle dari isi buku, run-sheet Meet the Author di acara launch, pertanyaan live Q&A, dan undangan komunitas." />
      </div>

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
          <Link href={`${base}/leads?s=arc`} className="btn-ghost text-xs print:hidden">Kelola pembaca awal</Link>
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {revs.map((r) => (
            <figure key={r.id} className="rounded-2xl border border-[var(--brand-line)] bg-[var(--ground)] p-4">
              <div className="text-[var(--accent)]" aria-label={`${r.rating} bintang`}>{"★".repeat(r.rating ?? 0)}</div>
              <blockquote className="mt-1 text-sm leading-relaxed">&ldquo;{r.quote}&rdquo;</blockquote>
              <figcaption className="mt-2 text-xs text-[var(--ink-3)]">— {r.name}{r.note ? `, ${r.note}` : ""}{r.review_url ? <> · <a href={r.review_url} target="_blank" rel="noreferrer" className="underline">sumber</a></> : null}</figcaption>
            </figure>))}
          {!revs.length && <p className="text-sm text-[var(--ink-3)]">Belum ada ulasan. Undang pembaca awal di menu Leads & Closing, lalu catat ulasan mereka di sana.</p>}
        </div>
      </section>
    </>
  );
}
