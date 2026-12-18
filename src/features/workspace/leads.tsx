import { FilePicker } from "@/components/file-picker";
import Link from "next/link";
import type { WorkspaceCtx } from "@/lib/workspace/context";
import { ActionForm } from "@/components/action-form";
import { addContact, updateContact, deleteContact, runKit } from "@/app/t/[slug]/launch-actions";
import { KitPanel, type KitRow } from "@/components/kit-panel";
import { AutoRefresh } from "@/components/office";
import { CopyButton } from "@/components/copy-button";
import { importChat, setStage, addMessages, makeVoice } from "@/app/t/[slug]/leads/actions";
import { loadPlatformConfig } from "@/lib/secrets";
import { ttsConfigured } from "@/lib/media/tts";

const STAGES = [
  { id: "cold", label: "Cold", hint: "baru kenal, tanya umum", tone: "border-sky-200 bg-sky-50 text-sky-800" },
  { id: "warm", label: "Warm", hint: "tertarik, tanya detail", tone: "border-amber-200 bg-amber-50 text-amber-800" },
  { id: "hot", label: "Hot", hint: "siap beli", tone: "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand-ink)]" },
  { id: "customer", label: "Customer", hint: "sudah beli", tone: "border-emerald-200 bg-emerald-50 text-emerald-800" },
] as const;
const STUCK_H = 48;
const dayAgo = () => new Date(Date.now() - 86_400_000).toISOString();
/** Warm/hot leads with no new message for 48h need a follow-up today. */
const isStuck = (stage?: string | null, last?: string | null) =>
  (stage === "warm" || stage === "hot") && !!last && Date.now() - Date.parse(last) > STUCK_H * 36e5;
const ago = (iso?: string | null) => {
  if (!iso) return "";
  const h = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 36e5));
  return h < 1 ? "baru saja" : h < 24 ? `${h} jam lalu` : `${Math.round(h / 24)} hari lalu`;
};

const TABS = [
  { id: "lead", label: "Pipeline leads", who: "Hazna & Aiza", why: "", statuses: [] },
  { id: "wa_list", label: "Daftar WhatsApp", who: "Hazna & Aiza", why: "Pembaca yang setuju menerima kabar. Aset milik Anda sendiri, tidak bergantung algoritma.",
    statuses: [["new", "Baru"], ["contacted", "Sudah dihubungi"], ["deal", "Sudah beli"], ["lost", "Tidak tertarik"]] },
  { id: "arc", label: "Pembaca awal (ARC)", who: "Citra & Aiza", why: "Kirim bab/buku sebelum launch, kumpulkan ulasan untuk bukti sosial di hari-H.",
    statuses: [["invited", "Diundang"], ["sent", "Bab terkirim"], ["read", "Sudah baca"], ["reviewed", "Sudah ulas"]] },
  { id: "rsvp", label: "Tamu acara", who: "Wulan", why: "Pendaftar acara launch di Gramedia, dari link/QR dan tamu yang datang langsung.",
    statuses: [["confirmed", "Terdaftar"], ["checked_in", "Hadir"], ["signed", "Sudah TTD"]] },
  { id: "corporate", label: "Corporate & pembelian besar", who: "Hazna", why: "Perusahaan, komunitas, sekolah yang membeli dalam jumlah banyak untuk hadiah atau pelatihan.",
    statuses: [["new", "Prospek"], ["contacted", "Penawaran dikirim"], ["deal", "Deal"], ["lost", "Batal"]] },
] as const;

export async function LeadsView({ ctx, searchParams }: { ctx: WorkspaceCtx; searchParams: { s?: string } }) {
  const { slug } = ctx;
  const sp = searchParams;
  const tab = TABS.find((t) => t.id === sp.s) ?? TABS[0];
  const { supabase, tenant, role } = ctx;
  const isLead = tab.id === "lead";
  const [rows, counts, kits, busy, leads, chats] = await Promise.all([
    supabase.from("contacts").select("id, name, phone, email, status, note, rating, quote, review_url, source, created_at, queue_no")
      .eq("tenant_id", tenant.id).eq("segment", tab.id).order("created_at", { ascending: false }).limit(500),
    supabase.from("contacts").select("segment").eq("tenant_id", tenant.id).limit(10000),
    supabase.from("agent_outputs").select("agent, kind, body, created_at").eq("tenant_id", tenant.id).in("agent", ["rani", "fajar"]).order("created_at", { ascending: false }).limit(10),
    supabase.from("jobs").select("kind, payload").eq("tenant_id", tenant.id).in("kind", ["wa_kit", "follow_up_kit", "lead_classify", "lead_voice"]).in("status", ["queued", "running"]),
    isLead
      ? supabase.from("contacts").select("id, name, phone, note, stage, score, stage_reason, next_action, reply_draft, reply_audio_path, stage_by, stage_at, last_message_at, created_at")
        .eq("tenant_id", tenant.id).eq("segment", "lead").order("last_message_at", { ascending: false, nullsFirst: false }).limit(400)
      : Promise.resolve({ data: [] as never[] }),
    isLead
      ? supabase.from("lead_messages").select("contact_id, direction, sender, body, sent_at, created_at")
        .eq("tenant_id", tenant.id).order("created_at", { ascending: false }).limit(600)
      : Promise.resolve({ data: [] as never[] }),
  ]);
  // Pesan suara: URL sementara lewat sesi user (RLS storage = folder tenant sendiri); vendor suara dicek di Pusat Kendali.
  const audioPaths = (leads.data ?? []).map((l) => l.reply_audio_path).filter((p): p is string => !!p);
  const [signedAudio, voiceReady, voiceFails] = isLead ? await Promise.all([
    audioPaths.length ? supabase.storage.from("tenant-files").createSignedUrls(audioPaths, 60 * 60 * 6).then((r) => r.data ?? []) : Promise.resolve([]),
    loadPlatformConfig().then(() => ttsConfigured()).catch(() => false),
    supabase.from("jobs").select("payload, last_error").eq("tenant_id", tenant.id).eq("kind", "lead_voice").eq("status", "failed")
      .gte("created_at", dayAgo()).order("created_at", { ascending: false }).limit(20).then((r) => r.data ?? []),
  ]) : [[], false, []];
  const audioUrl = new Map(signedAudio.flatMap((s) => (s.path && s.signedUrl ? [[s.path, s.signedUrl] as const] : [])));
  const voicing = new Set((busy.data ?? []).filter((j) => j.kind === "lead_voice").map((j) => String((j.payload as { contact_id?: string })?.contact_id)));
  const voiceError = (id: string) => voiceFails.find((j) => (j.payload as { contact_id?: string })?.contact_id === id)?.last_error as string | undefined;
  const kit = (a: string) => (kits.data ?? []).find((k) => k.agent === a) as KitRow;
  const isBusy = (k: string) => (busy.data ?? []).some((j) => j.kind === k);
  const reading = new Set((busy.data ?? []).filter((j) => j.kind === "lead_classify").map((j) => String((j.payload as { contact_id?: string })?.contact_id)));
  const L = leads.data ?? [];
  const byStage = (st: string | null) => L.filter((l) => (l.stage ?? null) === st);
  const lastMsgs = (id: string) => (chats.data ?? []).filter((m) => m.contact_id === id).slice(0, 4).reverse();
  const stuck = (l: (typeof L)[number]) => isStuck(l.stage, l.last_message_at);
  const hotN = byStage("hot").length, custN = byStage("customer").length;
  const conv = hotN + custN ? Math.round((custN / (hotN + custN)) * 100) : null;
  const n: Record<string, number> = {};
  for (const r of counts.data ?? []) n[r.segment] = (n[r.segment] ?? 0) + 1;
  const list = rows.data ?? [];
  const label = Object.fromEntries(tab.statuses) as Record<string, string>;
  const canDelete = ["owner", "admin"].includes(role);

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><div className="eyebrow">Leads & Closing</div><h1 className="page-title">Dari calon pembeli sampai jadi customer</h1>
          <p className="mt-1 max-w-2xl text-sm text-[var(--ink-2)]">Hazna membaca setiap chat, menandai seberapa siap calon pembeli membeli (Cold = baru kenal, Warm = tertarik, Hot = siap beli, Customer = sudah beli), lalu menyiapkan balasan berikutnya.</p></div>
        <a href={`/t/${slug}/pembaca/export?s=${tab.id}`} className="btn-ghost text-xs">Unduh CSV</a>
      </div>
      {(busy.data ?? []).length > 0 && <AutoRefresh every={6000} />}
      <nav className="flex gap-2 overflow-x-auto" aria-label="Segmen">
        {TABS.map((t) => (
          <Link key={t.id} href={`?s=${t.id}`} aria-current={t.id === tab.id ? "page" : undefined}
            className={`whitespace-nowrap rounded-full border px-4 py-2 text-sm ${t.id === tab.id ? "border-[var(--brand)] bg-[var(--brand)] text-white" : "border-[var(--brand-line)] bg-white hover:bg-[var(--brand-soft)]"}`}>
            {t.label} <span className="opacity-70">{n[t.id] ?? 0}</span>
          </Link>))}
      </nav>

      {isLead && (
        <>
          <section className="grid grid-cols-2 gap-3 md:grid-cols-5">
            {STAGES.map((st) => (
              <div key={st.id} className={`rounded-2xl border p-3 ${st.tone}`}>
                <div className="text-xs font-semibold">{st.label}</div>
                <b className="block text-2xl text-[var(--ink)]">{byStage(st.id).length}</b>
                <div className="text-xs opacity-80">{st.hint}</div>
              </div>))}
            <div className="col-span-2 rounded-2xl border border-[var(--brand-line)] bg-white p-3 md:col-span-1">
              <div className="text-xs font-semibold text-[var(--ink-3)]">Hot → Customer</div>
              <b className="block text-2xl">{conv === null ? "–" : `${conv}%`}</b>
              <div className="text-xs text-[var(--ink-3)]">{L.filter(stuck).length} lead macet &gt; {STUCK_H} jam</div>
            </div>
          </section>

          <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
            <section className="grid gap-3 md:grid-cols-2 2xl:grid-cols-4">
              {STAGES.map((st) => (
                <div key={st.id} className="flex min-h-40 flex-col rounded-2xl border border-[var(--brand-line)] bg-white p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <h2 className="font-semibold">{st.label}</h2><span className="badge">{byStage(st.id).length}</span>
                  </div>
                  <ul className="grid gap-2">
                    {byStage(st.id).map((l) => (
                      <li key={l.id} className={`rounded-xl border bg-[var(--ground)] p-3 text-sm ${stuck(l) ? "border-amber-400" : "border-[var(--brand-line)]"}`}>
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="truncate font-medium">{l.name}</div>
                            <div className="text-xs text-[var(--ink-3)]">{l.phone ? `+${l.phone} · ` : ""}{ago(l.last_message_at ?? l.created_at)}</div>
                          </div>
                          {l.score != null && <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-xs font-semibold text-[var(--brand)]">{l.score}</span>}
                        </div>
                        {reading.has(l.id) && <div className="mt-2 text-xs text-[var(--brand)]">Hazna sedang membaca chat…</div>}
                        {stuck(l) && <div className="mt-2 text-xs font-medium text-amber-700">Belum dibalas &gt; {STUCK_H} jam, segera follow-up</div>}
                        {l.stage_reason && <p className="mt-2 text-xs text-[var(--ink-2)]">{l.stage_reason}</p>}
                        <details className="mt-2">
                          <summary className="cursor-pointer text-xs font-medium text-[var(--brand)]">Langkah & balasan</summary>
                          {l.next_action && <p className="mt-2 text-xs"><b>Langkah:</b> {l.next_action}</p>}
                          {l.reply_draft && (
                            <div className="mt-2 rounded-lg border border-[var(--brand-line)] bg-white p-2 text-xs">
                              <p className="whitespace-pre-wrap">{l.reply_draft}</p>
                              <div className="mt-2 flex flex-wrap gap-2">
                                <CopyButton text={l.reply_draft} label="Salin" />
                                {l.phone && <a className="btn-ghost !px-2.5 !py-1 text-xs" target="_blank" rel="noreferrer" href={`https://wa.me/${l.phone}?text=${encodeURIComponent(l.reply_draft)}`}>Buka di WhatsApp</a>}
                              </div>
                              <div className="mt-2 border-t border-[var(--brand-line)] pt-2">
                                {l.reply_audio_path && audioUrl.get(l.reply_audio_path) && (
                                  <div className="grid gap-1.5">
                                    <audio controls preload="none" src={audioUrl.get(l.reply_audio_path)} className="h-8 w-full" />
                                    <a className="w-fit text-[var(--brand)] underline-offset-2 hover:underline" href={audioUrl.get(l.reply_audio_path)} download>Unduh pesan suara</a>
                                  </div>)}
                                {voicing.has(l.id)
                                  ? <p className="text-[var(--brand)]">Hazna sedang merekam pesan suara…</p>
                                  : voiceReady
                                    ? <form action={makeVoice.bind(null, slug, l.id)} className="mt-1.5"><button className="btn-ghost !px-2.5 !py-1 text-xs">{l.reply_audio_path ? "Rekam ulang suara" : "Buat pesan suara"}</button></form>
                                    : <p className="text-[var(--ink-3)]"><span className="badge">Belum terhubung</span> Pesan suara aktif setelah tim serahin mengisi layanan suara.</p>}
                                {!voicing.has(l.id) && voiceError(l.id) && <p className="mt-1 text-red-700">Suara gagal dibuat: {voiceError(l.id)}</p>}
                              </div>
                            </div>)}
                          {lastMsgs(l.id).length > 0 && (
                            <ul className="mt-2 grid gap-1 text-xs">
                              {lastMsgs(l.id).map((m, i) => (
                                <li key={i} className={`rounded-lg px-2 py-1 ${m.direction === "in" ? "bg-white" : "ml-6 bg-[var(--brand-soft)]"}`}>{String(m.body).slice(0, 220)}</li>))}
                            </ul>)}
                          <form action={addMessages.bind(null, slug, l.id)} className="mt-2 grid gap-1.5">
                            <textarea name="chat" rows={2} placeholder="Tempel chat terbaru (opsional), lalu baca ulang" className="input !mt-0 text-xs" />
                            <button className="btn-ghost w-fit !px-2.5 !py-1 text-xs">Baca ulang</button>
                          </form>
                          <form action={setStage.bind(null, slug, l.id)} className="mt-2 flex items-center gap-2">
                            <select name="stage" defaultValue={l.stage ?? "cold"} className="input !mt-0 !w-auto !py-1 text-xs">
                              {STAGES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
                            </select>
                            <button className="btn-ghost !px-2.5 !py-1 text-xs">Pindahkan</button>
                            {l.stage_by === "team" && <span className="text-xs text-[var(--ink-3)]">diatur tim</span>}
                          </form>
                        </details>
                      </li>))}
                    {!byStage(st.id).length && <li className="rounded-xl border border-dashed border-[var(--brand-line)] p-3 text-center text-xs text-[var(--ink-3)]">Kosong</li>}
                  </ul>
                </div>))}
              {byStage(null).length > 0 && (
                <div className="rounded-2xl border border-dashed border-[var(--brand-line)] bg-white p-3 md:col-span-2 2xl:col-span-4">
                  <h2 className="font-semibold">Sedang dibaca Hazna</h2>
                  <ul className="mt-2 flex flex-wrap gap-2 text-sm">{byStage(null).map((l) => <li key={l.id} className="badge">{l.name}</li>)}</ul>
                </div>)}
            </section>

            <aside className="card h-fit">
              <h2 className="h2">Tambah lead dari chat</h2>
              <p className="mt-1 text-xs text-[var(--ink-3)]">Tempel percakapan WhatsApp/DM, atau unggah file dari WhatsApp: buka chat → ⋮ → Lainnya → Ekspor chat → Tanpa media. Nomor yang sama otomatis digabung.</p>
              <ActionForm action={importChat.bind(null, slug)} submit="Minta Hazna membaca" className="mt-3 space-y-3">
                <label className="label">Nama calon pembeli<input name="name" placeholder="boleh kosong jika unggah file" className="input" /></label>
                <label className="label">WhatsApp<input name="phone" type="tel" inputMode="tel" placeholder="08…" className="input" /></label>
                <label className="label">Chat<textarea name="chat" rows={6} placeholder={"Halo kak, bukunya harganya berapa?\nBisa COD?"} className="input text-sm" /></label>
                <div><span className="label mb-1">atau file ekspor chat WhatsApp</span><FilePicker name="file" accept=".txt,text/plain" compact label="Pilih file chat" hint="File .txt dari menu Ekspor chat di WhatsApp" /></div>
                <label className="label">Catatan<input name="note" placeholder="sumber: iklan IG, acara, dll." className="input" /></label>
              </ActionForm>
              <p className="mt-3 text-xs text-[var(--ink-3)]">Setelah WhatsApp Business API & DM Instagram terhubung, chat masuk ke sini otomatis tanpa perlu ditempel.</p>
            </aside>
          </div>
        </>
      )}

      <details className="card" open={!isLead && tab.id === "wa_list"}>
        <summary className="cursor-pointer font-semibold">Kit balasan & follow-up siap pakai <span className="text-sm font-normal text-[var(--ink-3)]">· disusun Hazna & Aiza</span></summary>
        <div className="mt-4">
          <div className="grid gap-4 xl:grid-cols-2">
        <KitPanel vocab={ctx.vocab} employee="rani" title="Balasan WhatsApp & DM siap pakai" row={kit("rani")} busy={isBusy("wa_kit")} run={runKit.bind(null, slug, "wa_kit")}
          empty="FAQ, jawaban keberatan, pesan closing, dan broadcast untuk daftar WhatsApp. Disusun dari harga, link beli, dan bonus yang tim isi di Pertanyaan." />
        <KitPanel vocab={ctx.vocab} employee="fajar" title="Urutan pesan follow-up" row={kit("fajar")} busy={isBusy("follow_up_kit")} run={runKit.bind(null, slug, "follow_up_kit")}
          empty="Pengingat tamu acara, alur pembaca awal sampai memberi ulasan, dan permintaan review setelah buku diterima." />
      </div>
        </div>
      </details>

      {!isLead && <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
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
      </div>}
    </>
  );
}
