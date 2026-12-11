import Link from "next/link";
import { requireTenant } from "@/lib/tenant";
import { ActionForm } from "@/components/action-form";
import { addContact, updateContact, deleteContact, runKit } from "../launch-actions";
import { KitPanel, type KitRow } from "@/components/kit-panel";
import { AutoRefresh } from "@/components/office";

const TABS = [
  { id: "wa_list", label: "Daftar WhatsApp", who: "Hazna & Aiza", why: "Pembaca yang setuju menerima kabar. Aset milik Anda sendiri, tidak bergantung algoritma.",
    statuses: [["new", "Baru"], ["contacted", "Sudah dihubungi"], ["deal", "Sudah beli"], ["lost", "Tidak tertarik"]] },
  { id: "arc", label: "Pembaca awal (ARC)", who: "Citra & Aiza", why: "Kirim bab/buku sebelum launch, kumpulkan ulasan untuk bukti sosial di hari-H.",
    statuses: [["invited", "Diundang"], ["sent", "Bab terkirim"], ["read", "Sudah baca"], ["reviewed", "Sudah ulas"]] },
  { id: "rsvp", label: "Tamu acara", who: "Wulan", why: "Pendaftar acara launch di Gramedia, dari link/QR dan tamu yang datang langsung.",
    statuses: [["confirmed", "Terdaftar"], ["checked_in", "Hadir"], ["signed", "Sudah TTD"]] },
  { id: "corporate", label: "Corporate & pembelian besar", who: "Hazna", why: "Perusahaan, komunitas, sekolah yang membeli dalam jumlah banyak untuk hadiah atau pelatihan.",
    statuses: [["new", "Prospek"], ["contacted", "Penawaran dikirim"], ["deal", "Deal"], ["lost", "Batal"]] },
] as const;

export default async function Pembaca({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ s?: string }> }) {
  const { slug } = await params;
  const sp = await searchParams;
  const tab = TABS.find((t) => t.id === sp.s) ?? TABS[0];
  const { supabase, tenant, role } = await requireTenant(slug);
  const [rows, counts, kits, busy] = await Promise.all([
    supabase.from("contacts").select("id, name, phone, email, status, note, rating, quote, review_url, source, created_at, queue_no")
      .eq("tenant_id", tenant.id).eq("segment", tab.id).order("created_at", { ascending: false }).limit(500),
    supabase.from("contacts").select("segment").eq("tenant_id", tenant.id).limit(10000),
    supabase.from("agent_outputs").select("agent, kind, body, created_at").eq("tenant_id", tenant.id).in("agent", ["rani", "fajar"]).order("created_at", { ascending: false }).limit(10),
    supabase.from("jobs").select("kind").eq("tenant_id", tenant.id).in("kind", ["wa_kit", "follow_up_kit"]).in("status", ["queued", "running"]),
  ]);
  const kit = (a: string) => (kits.data ?? []).find((k) => k.agent === a) as KitRow;
  const isBusy = (k: string) => (busy.data ?? []).some((j) => j.kind === k);
  const n: Record<string, number> = {};
  for (const r of counts.data ?? []) n[r.segment] = (n[r.segment] ?? 0) + 1;
  const list = rows.data ?? [];
  const label = Object.fromEntries(tab.statuses) as Record<string, string>;
  const canDelete = ["owner", "admin"].includes(role);

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><div className="eyebrow">Pembaca & penjualan</div><h1 className="text-2xl font-semibold">Orang-orang yang akan membeli dan merekomendasikan buku</h1></div>
        <a href={`/t/${slug}/pembaca/export?s=${tab.id}`} className="btn-ghost text-xs">Unduh CSV</a>
      </div>
      {(busy.data ?? []).length > 0 && <AutoRefresh every={8000} />}
      <div className="grid gap-4 xl:grid-cols-2">
        <KitPanel employee="rani" title="Balasan WhatsApp & DM siap pakai" row={kit("rani")} busy={isBusy("wa_kit")} run={runKit.bind(null, slug, "wa_kit")}
          empty="FAQ, jawaban keberatan, pesan closing, dan broadcast untuk daftar WhatsApp. Disusun dari harga, link beli, dan bonus yang tim isi di Pertanyaan." />
        <KitPanel employee="fajar" title="Urutan pesan follow-up" row={kit("fajar")} busy={isBusy("follow_up_kit")} run={runKit.bind(null, slug, "follow_up_kit")}
          empty="Pengingat tamu acara, alur pembaca awal sampai memberi ulasan, dan permintaan review setelah buku diterima." />
      </div>
      <nav className="flex gap-2 overflow-x-auto" aria-label="Segmen">
        {TABS.map((t) => (
          <Link key={t.id} href={`?s=${t.id}`} aria-current={t.id === tab.id ? "page" : undefined}
            className={`whitespace-nowrap rounded-full border px-4 py-2 text-sm ${t.id === tab.id ? "border-[var(--brand)] bg-[var(--brand)] text-white" : "border-[var(--brand-line)] bg-white hover:bg-[var(--brand-soft)]"}`}>
            {t.label} <span className="opacity-70">{n[t.id] ?? 0}</span>
          </Link>))}
      </nav>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <section className="card">
          <p className="text-sm text-[var(--ink-2)]">{tab.why} <span className="text-[var(--ink-3)]">Dikelola {tab.who}.</span></p>
          <div className="mt-3 flex flex-wrap gap-2 text-xs">
            {tab.statuses.map(([k, l]) => <span key={k} className="badge">{l}: {list.filter((c) => c.status === k).length}</span>)}
          </div>
          <ul className="mt-4 divide-y divide-[var(--brand-line)]">
            {list.map((c) => (
              <li key={c.id} className="py-3">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="font-medium">{c.name}{c.queue_no ? <span className="ml-2 text-xs text-[var(--ink-3)]">antrian #{c.queue_no}</span> : null}</div>
                    <div className="text-xs text-[var(--ink-3)]">
                      {c.phone ? <a href={`https://wa.me/${c.phone}`} target="_blank" rel="noreferrer" className="hover:text-[var(--brand)]">+{c.phone}</a> : "tanpa nomor"}
                      {c.email ? ` · ${c.email}` : ""} · {c.source === "rsvp_page" ? "dari halaman RSVP" : c.source === "walk_in" ? "datang langsung" : "ditambah tim"}
                    </div>
                    {c.note && <div className="mt-1 text-xs text-[var(--ink-2)]">{c.note}</div>}
                  </div>
                  <form action={updateContact.bind(null, slug, c.id)} className="flex items-center gap-2">
                    <select name="status" defaultValue={c.status} className="input !mt-0 !w-auto !py-1.5 text-xs">
                      {tab.statuses.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                      {!label[c.status] && <option value={c.status}>{c.status}</option>}
                    </select>
                    <button className="btn-ghost !px-2.5 !py-1.5 text-xs">Ubah</button>
                  </form>
                  {canDelete && <form action={deleteContact.bind(null, slug, c.id)}><button className="text-xs text-[var(--ink-3)] hover:text-red-700" aria-label={`Hapus ${c.name}`}>Hapus</button></form>}
                </div>
                {tab.id === "arc" && (
                  <details className="mt-2" open={!!c.quote}>
                    <summary className="cursor-pointer text-xs text-[var(--brand)]">{c.quote ? `Ulasan ${"★".repeat(c.rating ?? 0)}` : "Catat ulasan"}</summary>
                    <form action={updateContact.bind(null, slug, c.id)} className="mt-2 grid gap-2 md:grid-cols-[90px_1fr]">
                      <select name="rating" defaultValue={c.rating ?? 5} className="input !mt-0 text-xs">{[5, 4, 3, 2, 1].map((r) => <option key={r} value={r}>{"★".repeat(r)}</option>)}</select>
                      <input name="review_url" defaultValue={c.review_url ?? ""} placeholder="Link ulasan (Goodreads, marketplace, IG)" className="input !mt-0 text-xs" />
                      <textarea name="quote" defaultValue={c.quote ?? ""} rows={2} placeholder="Kutipan ulasan yang boleh dipakai di konten" className="input !mt-0 text-xs md:col-span-2" />
                      <button className="btn-ghost w-fit !py-1.5 text-xs">Simpan ulasan</button>
                    </form>
                  </details>)}
              </li>))}
            {!list.length && <li className="py-6 text-center text-sm text-[var(--ink-3)]">Belum ada. Tambahkan dari formulir di samping{tab.id === "rsvp" ? " atau bagikan link RSVP dari menu Launch" : ""}.</li>}
          </ul>
        </section>

        <aside className="card h-fit">
          <h2 className="h2">Tambah ke {tab.label.toLowerCase()}</h2>
          <ActionForm key={tab.id} action={addContact.bind(null, slug)} submit="Tambahkan" className="mt-3 space-y-3">
            <input type="hidden" name="segment" value={tab.id} />
            <label className="label">{tab.id === "corporate" ? "Nama perusahaan / PIC" : "Nama"}<input name="name" required className="input" /></label>
            <label className="label">WhatsApp<input name="phone" type="tel" inputMode="tel" placeholder="08…" className="input" /></label>
            {(tab.id === "arc" || tab.id === "corporate") && <label className="label">Email<input name="email" type="email" className="input" /></label>}
            <label className="label">Catatan<input name="note" placeholder={tab.id === "corporate" ? "Jumlah eksemplar, keperluan" : tab.id === "arc" ? "Akun IG / komunitas" : ""} className="input" /></label>
          </ActionForm>
        </aside>
      </div>
    </>
  );
}
