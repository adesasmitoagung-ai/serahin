import Link from "next/link";
import { Check, CircleCheckBig, Lightbulb, ListChecks, Send, Sparkles } from "lucide-react";
import type { WorkspaceCtx } from "@/lib/workspace/context";
import { dailySlots } from "@/lib/agents/slots";
import { employee } from "@/lib/workforce/catalog";
import { capabilitiesFor } from "@/lib/workforce/capability-state";
import { creditStatus, fmtCredits, loadCapabilityFacts } from "@/lib/workforce/tenant-capabilities";
import { ROOMS, TEAM as ALL_TEAM, TWIN, liveState, memberFor, jobSentence, memberByKind, memberById, type Facts } from "@/lib/team";
import { Office, AutoRefresh, Avatar, type DeskVM } from "@/components/office";
import { runWorkerNow, sendBrief } from "@/app/t/[slug]/actions";
import { FORMAT_LABEL } from "@/components/content-card";
import { getPlaybook, intakeStats } from "@/lib/playbooks";
import { featureFor, featureVisible } from "@/lib/workspace/features";
import { say } from "@/lib/workspace/vocab";
import { FiturStrip } from "./etalase";
import { InstagramStatus } from "./instagram-status";
import { MEDIA_COLS, resolveMedia, type MediaRow } from "@/lib/media/urls";

const TZ = "Asia/Jakarta";
const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString("id-ID", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
const fmtDay = (iso: string) => new Date(iso).toLocaleString("id-ID", { timeZone: TZ, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

const JOB_STATUS: Record<string, string> = { queued: "menunggu giliran", running: "sedang dikerjakan", done: "selesai", failed: "gagal" };
const PILLARS = [["Inspirasi", 30], ["Edukasi", 25], ["Cerita", 20], ["Bukti sosial", 15], ["Penjualan", 10]] as const;
const CHANNELS = [
  ["Instagram", "Awareness, cerita, komunitas", "main"], ["TikTok", "Ditemukan lewat video pendek", "main"],
  ["Facebook", "Komunitas, audiens 30+", ""], ["LinkedIn", "Kredibilitas pemilik bisnis", ""], ["YouTube", "Video panjang & edukasi", ""],
  ["Landing page", "Info produk & pembelian", "sale"], ["WhatsApp", "Pertanyaan & tindak lanjut", "sale"], ["Marketplace", "Transaksi", "sale"],
] as const;

export async function KantorView({ ctx }: { ctx: WorkspaceCtx }) {
  const { slug, base } = ctx;
  // Hanya karyawan AI yang aktif di tenant ini yang punya meja (id lama di lib/team dipetakan lewat katalog).
  const TEAM = ALL_TEAM.filter((m) => { const e = employee(m.id); return !!e && ctx.active.has(e.id); });
  const twinOn = ctx.active.has("dimas");
  const { supabase, tenant, role, branding } = ctx;
  const today = new Date().toLocaleDateString("en-CA", { timeZone: TZ });
  const monthStart = today.slice(0, 8) + "01";
  const T = tenant.id;

  const [capFacts, credit, jobs, items, signals, kb, pubs, channels, cfg, approvals, briefs, pending, intake, outputs, contacts, doneToday, ideasToday, claimRules] = await Promise.all([
    loadCapabilityFacts(ctx),
    creditStatus(supabase, T),
    supabase.from("jobs").select("kind, status, created_at, last_error").eq("tenant_id", T).order("created_at", { ascending: false }).limit(40),
    supabase.from("content_items").select("status, pillar, plan_date, format, credit_estimate, source_mode").eq("tenant_id", T),
    supabase.from("signals").select("source_type").eq("tenant_id", T).limit(5000),
    supabase.from("kb_documents").select("status, chunk_count, kind").eq("tenant_id", T),
    supabase.from("publications").select("status").eq("tenant_id", T),
    supabase.from("channels").select("id", { count: "exact", head: true }).eq("tenant_id", T),
    supabase.from("tenant_config").select("avatar, research, quotas").eq("tenant_id", T).single(),
    supabase.from("approvals").select("decision, created_at").eq("tenant_id", T).order("created_at", { ascending: false }).limit(10),
    supabase.from("briefs").select("agent, body, created_at").eq("tenant_id", T).order("created_at", { ascending: false }).limit(30),
    supabase.from("content_items").select("id, hook, format, platforms, pillar").eq("tenant_id", T).eq("status", "pending_approval").order("created_at").limit(3),
    supabase.from("intake_answers").select("question_key, answer").eq("tenant_id", T),
    supabase.from("agent_outputs").select("agent").eq("tenant_id", T).limit(500),
    supabase.from("contacts").select("segment, status").eq("tenant_id", T).limit(10000),
    supabase.from("jobs").select("id", { count: "exact", head: true }).eq("tenant_id", T).eq("status", "done").gte("created_at", `${today}T00:00:00+07:00`),
    supabase.from("signals").select("id", { count: "exact", head: true }).eq("tenant_id", T).gte("created_at", `${today}T00:00:00+07:00`),
    supabase.from("claim_rules").select("id", { count: "exact", head: true }).eq("tenant_id", T).eq("active", true),
  ]);
  // Gambar scene pertama untuk kartu "Menunggu persetujuan", supaya klien melihat kontennya, bukan hanya judul.
  const pendIds = (pending.data ?? []).map((p) => p.id);
  const { data: pendAssets } = pendIds.length
    ? await supabase.from("assets").select(MEDIA_COLS).eq("tenant_id", T).eq("kind", "image").in("content_item_id", pendIds).order("position")
    : { data: [] };
  const pendingThumbs = new Map<string, string>();
  for (const m of await resolveMedia(supabase, (pendAssets ?? []) as MediaRow[])) {
    if (m.view && !pendingThumbs.has(m.content_item_id)) pendingThumbs.set(m.content_item_id, m.view);
  }
  const bookTitle = (intake.data ?? []).find((r) => r.question_key === "book_title")?.answer;
  const ask = intakeStats(getPlaybook(), Object.fromEntries((intake.data ?? []).map((r) => [r.question_key, r.answer])));

  const itemRows = items.data ?? [];
  const byStatus: Record<string, number> = {};
  for (const i of itemRows) byStatus[i.status] = (byStatus[i.status] ?? 0) + 1;
  const sig = { book: 0, viral: 0, conversation: 0 } as Facts["signals"];
  for (const s of signals.data ?? []) sig[s.source_type as keyof typeof sig]++;
  const pubRows = pubs.data ?? [];
  const avatar = (cfg.data?.avatar ?? {}) as { avatar_id?: string | null };
  const facts: Facts = {
    jobs: jobs.data ?? [],
    kbDocs: kb.data?.length ?? 0,
    kbChunks: (kb.data ?? []).reduce((a, d) => a + (d.chunk_count ?? 0), 0),
    signals: sig,
    items: byStatus,
    publications: {
      scheduled: pubRows.filter((p) => p.status === "scheduled").length,
      published: pubRows.filter((p) => p.status === "published").length,
      exported: pubRows.filter((p) => p.status === "exported").length,
    },
    channels: channels.count ?? 0,
    avatarReady: !!avatar.avatar_id,
    researchEnabled: !!(cfg.data?.research as { enabled?: boolean } | null)?.enabled,
    outputs: {},
    contacts: {},
  };
  for (const o of outputs.data ?? []) facts.outputs![o.agent] = (facts.outputs![o.agent] ?? 0) + 1;
  for (const c of contacts.data ?? []) {
    const k = facts.contacts!;
    k[c.segment] = (k[c.segment] ?? 0) + 1;
    if (c.segment === "arc" && c.status === "reviewed") k.arc_reviewed = (k.arc_reviewed ?? 0) + 1;
    if (["media", "podcast", "creator"].includes(c.segment) && c.status !== "new") k.pr_contacted = (k.pr_contacted ?? 0) + 1;
  }

  const briefRows = briefs.data ?? [];
  const vm = (m: (typeof ALL_TEAM)[number] | typeof TWIN, room: string): DeskVM => ({
    ...(({ role, job, how }) => ({ role, job, how }))(memberFor(m, ctx.vocab)),
    id: m.id, name: m.name, room, color: m.color, ...liveState(m, facts, ctx.vocab),
    caps: employee(m.id) ? capabilitiesFor(employee(m.id)!.id, capFacts) : undefined, profile: employee(m.id)?.id,
    briefs: briefRows.filter((b) => b.agent === m.id).slice(0, 3).map((b) => ({ body: b.body, at: fmtDay(b.created_at) })),
  });
  const desks = TEAM.map((m) => vm(m, m.room));
  const twin = vm(TWIN, "studio");
  const working = desks.filter((d) => d.status === "work").length;
  const active = desks.filter((d) => d.status !== "soon").length;

  // Activity feed from real rows.
  type F = { at: string; who: string; text: string };
  const feed: F[] = [];
  for (const j of facts.jobs) {
    const m = memberByKind(j.kind); const s = jobSentence(j.kind, j.status, ctx.vocab);
    if (m && s) feed.push({ at: j.created_at, who: m.id, text: s });
  }
  for (const a of approvals.data ?? []) feed.push({ at: a.created_at, who: a.decision === "approved" ? "yoga" : "sekar", text: a.decision === "approved" ? "menerima naskah yang Anda setujui" : "menerima catatan revisi dari Anda" });
  for (const b of briefRows.slice(0, 10)) feed.push({ at: b.created_at, who: b.agent, text: "menerima arahan baru dari Anda" });
  feed.sort((a, b) => b.at.localeCompare(a.at));

  const target = dailySlots((cfg.data?.quotas ?? {}) as Record<string, unknown>).length;
  const readyToday = itemRows.filter((i) => i.plan_date === today && ["ready", "scheduled", "published"].includes(i.status)).length;
  const hour = Number(new Date().toLocaleString("en-US", { timeZone: TZ, hour: "numeric", hourCycle: "h23" }));
  const greet = hour < 11 ? "Selamat pagi" : hour < 15 ? "Selamat siang" : hour < 19 ? "Selamat sore" : "Selamat malam";
  const name = (branding.display_name ?? "").trim();
  const launchDays = branding.launch_date ? Math.ceil((Date.parse(branding.launch_date + "T00:00:00+07:00") - Date.parse(today + "T00:00:00+07:00")) / 864e5) : null;

  const line = [
    ["Riset", sig.book + sig.viral + sig.conversation, "topik terkumpul", "laras"],
    ["Naskah", (byStatus.idea ?? 0) + (byStatus.scripting ?? 0) + (byStatus.qc ?? 0), "sedang disiapkan", "sekar"],
    ["Persetujuan", byStatus.pending_approval ?? 0, "menunggu Anda", "tari"],
    ["Video", (byStatus.approved ?? 0) + (byStatus.producing ?? 0) + (byStatus.ready ?? 0), "diproduksi / siap", "dimas"],
    ["Tayang", facts.publications.scheduled + facts.publications.published, "terjadwal / tayang", "yoga"],
    ["Closing", facts.contacts?.wa_list ?? 0, "di daftar WhatsApp", "rani"],
  ] as const;

  // Video Studio: posisi tiap video di jalur angle → naskah → persetujuan → produksi → siap.
  const studioRows = itemRows.filter((i) => i.format === "video_scenes");
  const sc = (...st: string[]) => studioRows.filter((i) => st.includes(i.status)).length;
  const studioFailed = sc("failed");

  // Daftar "Perlu Anda lakukan": hanya hal yang menunggu klien, urut dari yang paling mendesak.
  const canDecide = ["owner", "admin", "approver"].includes(role);
  const canRelease = ["owner", "admin"].includes(role);
  const pendingCount = byStatus.pending_approval ?? 0;
  const pendingCredits = itemRows.filter((i) => i.status === "pending_approval" && i.format === "video_scenes" && i.source_mode !== "naskah")
    .reduce((n, i) => n + Number(i.credit_estimate ?? 0), 0);
  // Studio cukup satu dokumen siap apa pun (mis. naskah buku), sama dengan app.studio_submit.
  const hasReadyDoc = (kb.data ?? []).some((d) => d.status === "ready");
  const failedOther = (byStatus.failed ?? 0) - studioFailed;
  type Todo = { key: string; tone: "bad" | "warn" | "info"; title: string; detail?: string; href?: string; cta?: string };
  const todos: Todo[] = [];
  if (credit.quota != null && credit.used >= credit.quota * 0.9)
    todos.push({ key: "kredit", tone: credit.used >= credit.quota ? "bad" : "warn", title: credit.used >= credit.quota ? "Kredit bulan ini habis" : "Kredit bulan ini hampir habis",
      detail: `${fmtCredits(credit.used)} dari ${fmtCredits(credit.quota)} terpakai. Hubungi tim serahin untuk menambah kuota.` });
  if (pendingCount)
    todos.push(canDecide
      ? { key: "setuju", tone: "warn", title: `${pendingCount} konten menunggu persetujuan Anda`, detail: pendingCredits ? `Termasuk video ≈ ${fmtCredits(pendingCredits)} bila semua disetujui.` : "Sudah dicek Tari. Setujui atau beri catatan revisi.", href: `${base}/approval`, cta: "Tinjau" }
      : { key: "setuju", tone: "info", title: `${pendingCount} konten menunggu keputusan pemilik atau approver`, href: `${base}/approval`, cta: "Lihat" });
  if (sc("pilih_angle"))
    todos.push({ key: "angle", tone: "warn", title: `${sc("pilih_angle")} video menunggu Anda memilih angle`, detail: "Arif menyiapkan 3 pilihan sudut cerita. Pilih satu, Sekar langsung menulis naskahnya.", href: `${base}/produksi/buat`, cta: "Pilih angle" });
  if (sc("butuh_izin"))
    todos.push({ key: "izin", tone: "warn", title: `${sc("butuh_izin")} video butuh izin biaya`, detail: canRelease ? "Estimasi kreditnya di atas batas per video. Izinkan bila memang dibutuhkan." : "Estimasi kreditnya di atas batas per video. Hanya pemilik atau admin yang bisa mengizinkan.", href: `${base}/produksi/buat`, cta: canRelease ? "Tinjau biaya" : "Lihat" });
  if (studioFailed || failedOther > 0)
    todos.push({ key: "gagal", tone: "bad", title: `${studioFailed + Math.max(0, failedOther)} hasil produksi gagal dibuat`, detail: "Kredit tidak dipotong untuk bagian yang gagal. Coba buat ulang.", href: `${base}/produksi?t=gagal`, cta: "Lihat & ulangi" });
  if (ask.openCritical.length)
    todos.push({ key: "tanya", tone: "warn", title: `Tim AI butuh ${ask.openCritical.length} jawaban penting dari Anda`, detail: `Contoh: ${ask.openCritical.slice(0, 2).map((q) => q.label).join("; ")}. Jawaban dipakai di caption, balasan WhatsApp, dan halaman jualan.`, href: `${base}/pertanyaan`, cta: "Jawab sekarang" });
  if (!claimRules.error && !claimRules.count)
    todos.push({ key: "aturan", tone: "info", title: "Aturan klaim belum diisi", detail: "Tim AI tidak menambah larangan sendiri, jadi semua klaim akan lolos pemeriksaan aturan.", href: `${base}/aturan`, cta: "Isi aturan" });
  if (!hasReadyDoc && ctx.active.has("dimas"))
    todos.push({ key: "produk", tone: "info", title: "Dokumen bisnis belum ada", detail: "Isi Info produk atau unggah dokumen (mis. naskah buku). Semua video diambil dari dokumen ini.", href: `${base}/kb`, cta: "Isi dokumen" });

  const inWork = (byStatus.idea ?? 0) + (byStatus.scripting ?? 0) + (byStatus.qc ?? 0) + (byStatus.pilih_angle ?? 0);
  const shipped = (byStatus.ready ?? 0) + (byStatus.scheduled ?? 0) + (byStatus.published ?? 0);
  const inProd = (byStatus.approved ?? 0) + (byStatus.producing ?? 0);
  const open = (seg: string) => { const f = featureFor(seg); return !!f && featureVisible(f, ctx.active, ctx.features); };
  const flow = [
    { t: "Anda isi bahan", who: "Anda", d: "Dokumen bisnis, info produk, dan jawaban pertanyaan tim.", href: open("kb") ? `${base}/kb` : null,
      done: facts.kbDocs > 0, now: facts.kbDocs === 0, state: facts.kbDocs ? `${facts.kbDocs} dokumen dipelajari` : "Belum ada dokumen. Mulai di sini." },
    { t: "Riset & menulis", who: "Tim AI", d: "Mencari topik, menyusun rencana, menulis naskah, lalu dicek.", href: open("rencana") ? `${base}/rencana` : null,
      done: inWork + pendingCount + inProd + shipped > 0, now: false, state: inWork ? `${inWork} konten sedang disiapkan` : "Menunggu bahan atau rencana berikutnya" },
    { t: "Anda menyetujui", who: "Anda", d: "Tidak ada yang tayang atau diproduksi tanpa persetujuan Anda.", href: open("approval") ? `${base}/approval` : null,
      done: pendingCount === 0 && inProd + shipped > 0, now: pendingCount > 0, state: pendingCount ? `${pendingCount} menunggu keputusan Anda` : "Tidak ada yang menunggu" },
    { t: "Produksi & tayang", who: "Tim AI", d: "Video dibuat, diberi label AI, lalu dijadwalkan per platform.", href: open("produksi") ? `${base}/produksi` : null,
      done: shipped > 0, now: false, state: inProd || shipped ? `${inProd} diproduksi · ${shipped} siap/tayang` : "Belum ada yang diproduksi" },
  ];

  const month = itemRows.filter((i) => String(i.plan_date) >= monthStart);
  const mixTotal = month.length;
  const pillarCount = (p: string) => month.filter((i) => (i.pillar ?? "").toLowerCase().includes(p.toLowerCase().split(" ")[0])).length;
  const isOps = ["owner", "admin"].includes(role);

  return (
    <>
      <AutoRefresh />
      {/* Hero: sapaan, satu kalimat status, satu tombol utama. Angka detail ada di baris di bawahnya. */}
      <section className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
        <div>
          <div className="flex items-center gap-3">
            <span className="rounded-full border-[3px] border-[var(--accent)]"><Avatar color="#c2186f" photo={branding.author_photo_url} size={52} /></span>
            {bookTitle && (
              <div aria-label={`Sampul buku ${bookTitle}`} className="relative flex h-[76px] w-14 -rotate-3 flex-col justify-end rounded-[3px_6px_6px_3px] bg-[linear-gradient(160deg,#ff3ea5,#e0007a)] p-1.5 text-white shadow-[4px_6px_0_#0003]">
                <b className="text-xs font-bold leading-[0.95]">{bookTitle}</b>
              </div>)}
            <span className="eyebrow">Kantor tim pemasaran {tenant.name}</span>
          </div>
          <h1 className="mt-3 text-3xl font-bold leading-tight tracking-tight text-[var(--ink)] md:text-4xl [text-wrap:balance]">
            {greet}{name ? `, ${name}` : ""}.
          </h1>
          <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-[var(--ink-2)]">
            {todos.length
              ? <><b className="text-[var(--ink)]">{todos.length} hal menunggu keputusan Anda.</b> Sisanya dikerjakan {active} karyawan AI Anda, dan tidak ada yang tayang sebelum Anda setujui.</>
              : <>Tidak ada yang menunggu Anda. {working > 0 ? `${working} karyawan AI sedang bekerja` : `${active} karyawan AI siap bekerja`}; hasilnya muncul di sini saat butuh keputusan Anda.</>}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href={`${base}/produksi/buat`} className="btn"><Sparkles aria-hidden className="h-4 w-4" />Buat konten baru</Link>
            {pendingCount > 0 && <Link href={`${base}/approval`} className="btn-ghost"><CircleCheckBig aria-hidden className="h-4 w-4" />Tinjau {pendingCount} konten</Link>}
          </div>
        </div>
        {launchDays !== null && (
          <div className="rounded-2xl bg-[var(--brand)] px-5 py-4 text-white lg:min-w-56">
            <span className="block text-sm text-white/85">{branding.launch_label || "Menuju launch"}</span>
            <b className="block text-3xl font-bold">{launchDays > 0 ? `${launchDays} hari lagi` : launchDays === 0 ? "Hari ini" : "Sudah launch"}</b>
          </div>
        )}
      </section>

      {/* Ringkasan hari ini: empat angka, masing-masing dengan arti singkat. */}
      <section aria-label="Ringkasan hari ini" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Stat icon={<Send aria-hidden className="h-4 w-4" />} v={target ? `${readyToday}/${target}` : readyToday} l="Siap tayang hari ini" hint={target ? `Target harian ${target} konten` : "Konten yang lolos cek hari ini"} />
        <Stat icon={<CircleCheckBig aria-hidden className="h-4 w-4" />} v={pendingCount} l="Menunggu persetujuan" hint={pendingCount ? "Klik untuk meninjau" : "Tidak ada yang menunggu"} href={`${base}/approval`} hot={pendingCount > 0} />
        <Stat icon={<Lightbulb aria-hidden className="h-4 w-4" />} v={ideasToday.count ?? 0} l="Ide konten baru" hint="Dari dokumen, tren, dan chat pelanggan" />
        <Stat icon={<ListChecks aria-hidden className="h-4 w-4" />} v={doneToday.count ?? 0} l="Tugas tim selesai" hint="Sejak pukul 00.00 WIB" />
      </section>

      {/* Yang perlu dilakukan klien: satu daftar, satu tombol per tindakan. */}
      <section className="card" aria-labelledby="todo-h">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="todo-h" className="section-title">{todos.length ? `Perlu Anda lakukan (${todos.length})` : "Semua beres"}</h2>
          <span className="text-xs text-[var(--ink-3)]">Diperbarui otomatis</span>
        </div>
        {todos.length === 0 ? (
          <p className="mt-1 text-sm text-[var(--ink-3)]">Tidak ada yang menunggu Anda. Mau menambah konten? Pilih jenisnya di bawah.</p>
        ) : (
          <ul className="mt-2 divide-y divide-[var(--brand-line)]">
            {todos.map((t) => (
              <li key={t.key} className="py-3">
                <div className="flex flex-wrap items-center gap-3">
                  <span aria-hidden className={`h-2.5 w-2.5 shrink-0 rounded-full ${t.tone === "bad" ? "bg-red-600" : t.tone === "warn" ? "bg-amber-500" : "bg-[var(--brand)]"}`} />
                  <div className="min-w-0 flex-1 basis-[calc(100%-2rem)] sm:basis-0">
                    <p className="font-semibold">{t.title}</p>
                    {t.detail && <p className="text-sm text-[var(--ink-3)]">{t.detail}</p>}
                  </div>
                  {t.href && t.cta && <Link href={t.href} className={`${t.tone === "info" ? "btn-ghost" : "btn"} ml-5 w-[calc(100%-1.25rem)] shrink-0 sm:ml-0 sm:w-auto`}>{t.cta}</Link>}
                </div>
                {t.key === "setuju" && (pending.data?.length ?? 0) > 0 && (
                  <div className="mt-3 grid gap-2 sm:grid-cols-2 sm:pl-5 lg:grid-cols-3">
                    {pending.data!.map((p) => {
                      const thumb = pendingThumbs.get(p.id);
                      return (
                        <Link key={p.id} href={`${base}/approval`} className="flex min-h-11 gap-3 rounded-xl border border-[var(--brand-line)] bg-[var(--ground)] p-2 transition-colors duration-150 hover:border-[var(--brand)]">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          {thumb ? <img src={thumb} alt="" loading="lazy" className="aspect-[9/16] w-12 shrink-0 rounded-lg object-cover" />
                            : <span aria-hidden className="aspect-[9/16] w-12 shrink-0 rounded-lg bg-[linear-gradient(160deg,var(--brand),var(--brand-ink))]" />}
                          <span className="min-w-0 self-center">
                            <span className="block text-xs text-[var(--ink-3)]">{FORMAT_LABEL[p.format] ?? p.format}</span>
                            <span className="mt-0.5 line-clamp-2 block text-sm font-semibold leading-snug">{p.hook}</span>
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Status Instagram tayang otomatis: selalu tampil, juga sebelum koneksinya aktif. */}
      <InstagramStatus ctx={ctx} />

      <FiturStrip ctx={ctx} />

      {/* Satu jalur produksi (riset sampai closing) + aktivitas tim. */}
      <section className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="card">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="section-title">Jalur produksi</h2>
            <Link href={`${base}/produksi`} className="text-sm font-semibold text-[var(--brand)] hover:underline">Lihat hasil produksi</Link>
          </div>
          <p className="text-sm text-[var(--ink-3)]">Posisi semua konten Anda saat ini, dari ide sampai calon pembeli di WhatsApp.</p>
          <ol className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-6">
            {line.map(([t, v, w, who], i) => (
              <li key={t} className="relative flex min-h-[104px] flex-col rounded-2xl border border-[var(--brand-line)] bg-[var(--ground)] p-3">
                <div className="text-sm font-semibold">{t}</div>
                <b className={`block text-2xl font-bold ${v > 0 ? "text-[var(--brand)]" : "text-[var(--ink-3)]"}`}>{v}</b>
                <div className="mt-auto text-xs leading-snug text-[var(--ink-3)]">{w}<span className="block font-medium text-[var(--ink-2)]">{memberById(who)?.name}</span></div>
                {i < line.length - 1 && <span aria-hidden className="absolute -right-[9px] top-1/2 z-10 hidden h-2 w-2 -translate-y-1/2 rotate-45 border-r-2 border-t-2 border-[var(--brand)] xl:block" />}
              </li>
            ))}
          </ol>
          {studioFailed > 0 && (
            <p className="mt-3 text-sm text-red-700">{studioFailed} video gagal diproduksi. Kredit tidak dipotong. <Link href={`${base}/produksi?t=gagal`} className="font-semibold underline">Buat ulang</Link></p>
          )}
        </div>
        <div className="card">
          <div className="flex items-baseline justify-between"><h2 className="section-title">Aktivitas tim</h2><span className="text-xs text-[var(--ink-3)]">Diperbarui otomatis</span></div>
          {feed.length === 0
            ? <p className="mt-3 text-sm text-[var(--ink-3)]">Belum ada aktivitas. Tim mulai bekerja setelah Anda mengisi <Link href={`${base}/kb`} className="font-semibold text-[var(--brand)] underline">Info produk</Link>.</p>
            : <ul className="mt-3 max-h-80 divide-y divide-[var(--brand-line)] overflow-y-auto">
                {feed.slice(0, 15).map((f, i) => {
                  const m = memberById(f.who);
                  return (
                    <li key={i} className="feed-in grid grid-cols-[28px_minmax(0,1fr)_auto] items-center gap-2.5 py-2.5 text-sm">
                      <span className="grid h-7 w-7 place-items-center rounded-full text-xs font-semibold text-white" style={{ background: m?.color ?? "#888" }}>{(m?.name ?? "?")[0]}</span>
                      <span><b>{m?.name ?? f.who}</b> {f.text}</span>
                      <time className="text-xs text-[var(--ink-3)]">{fmtTime(f.at)}</time>
                    </li>
                  );
                })}
              </ul>}
        </div>
      </section>

      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="section-title">Meja kerja tim AI Anda</h2>
          <p className="text-sm text-[var(--ink-3)]">Apa yang sedang dikerjakan tiap karyawan. Klik nama untuk melihat semua kemampuannya.</p>
        </div>
        <Link href={`${base}/tim`} className="text-sm font-semibold text-[var(--brand)] hover:underline">Semua kemampuan tim</Link>
      </div>
      <Office base={base} rooms={ROOMS.map((r) => ({ ...r, desc: say(r.desc, ctx.vocab) }))} desks={desks} twin={twinOn ? twin : null} photo={branding.author_photo_url}
        canBrief={["owner", "admin", "approver", "editor"].includes(role)} sendBrief={sendBrief.bind(null, slug)} />

      {/* Materi strategi: dilipat supaya Beranda fokus pada tindakan dan hasil. */}
      <details className="card">
        <summary className="cursor-pointer text-lg font-semibold">Bagaimana tim ini bekerja?</summary>
        <div className="mt-4 space-y-4">
      <ol className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {flow.map((f, i) => (
          <li key={f.t}>
            <FlowCard href={f.href} className={`flex h-full gap-3 rounded-2xl border bg-white p-3 ${f.href ? "hover:border-[var(--brand)]" : ""} ${f.now ? "border-amber-300 ring-2 ring-amber-100" : "border-[var(--brand-line)]"}`}>
              <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-sm font-semibold ${f.done ? "bg-[var(--brand)] text-white" : f.now ? "bg-amber-500 text-white" : "bg-[var(--ground)] text-[var(--ink-3)]"}`}>{f.done ? <Check aria-hidden className="h-4 w-4" /> : i + 1}</span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold">{f.t} <span className="font-normal text-[var(--ink-3)]">({f.who})</span></span>
                <span className="block text-xs text-[var(--ink-2)]">{f.d}</span>
                <span className={`mt-1 block text-xs font-medium ${f.now ? "text-amber-800" : "text-[var(--ink-3)]"}`}>{f.state}</span>
              </span>
            </FlowCard>
          </li>
        ))}
      </ol>
      <p className="max-w-3xl text-sm text-[var(--ink-2)]">Tim dibagi tiga ruangan seperti agensi: <b>Riset &amp; Strategi</b> menentukan apa yang perlu dibicarakan, <b>Studio Produksi</b> membuat naskah, gambar, dan video, dan <b>Distribusi &amp; Penjualan</b> menayangkan, membalas DM dan WhatsApp, lalu mengarahkan pelanggan ke link beli. Operator manusia dari tim serahin ikut mengawasi.</p>
      {/* Reader journey */}
      <section>
        <h2 className="text-lg font-semibold">Perjalanan pelanggan: dari kenal sampai membeli</h2>
        <details className="mt-1 text-sm"><summary className="cursor-pointer font-medium text-[var(--brand)]">Kenapa dibagi tiga tahap?</summary>
          <p className="mt-2 max-w-3xl text-[var(--ink-2)]">Orang jarang membeli saat pertama kali melihat sebuah produk. Mereka perlu <b>kenal</b> (video pendek dan cerita brand), lalu <b>merasa terhubung</b> (edukasi, testimoni, live Q&amp;A), baru <b>membeli</b> (penawaran, WhatsApp, marketplace). Setiap tahap punya karyawan dan ukuran keberhasilannya sendiri.</p></details>
        <div className="mt-4 grid gap-3">
          {([
            ["tofu", "Kenal", "Ditemukan", "Video pendek, cerita di balik brand, perkenalan pemilik, edukasi singkat, liputan media.", "Jangkauan, penonton video, kunjungan profil"],
            ["mofu", "Terhubung", "Membangun kedekatan", "Carousel insight, interview & podcast, testimoni pelanggan, live Q&A, landing page.", "Disimpan & dibagikan, klik link, pertanyaan masuk"],
            ["bofu", "Membeli", "Mendorong pembelian", "Penawaran khusus, testimoni, retargeting, link marketplace, ajakan WhatsApp.", "Klik beli, pembelian, biaya per pembelian"],
          ] as const).map(([k, s, t, a], i) => (
            <div key={k} className="grid gap-3 rounded-2xl border border-[var(--brand-line)] bg-[var(--ground)] p-4 md:grid-cols-[180px_minmax(0,1fr)] md:items-center md:gap-5">
              <div>
                <div className="eyebrow">{i + 1} · {s}</div>
                <h3 className="text-lg font-semibold leading-tight">{t}</h3>
              </div>
              <div>
                <p className="text-sm text-[var(--ink-2)]">{a}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {TEAM.filter((m) => m.stage === k).map((m) => <span key={m.id} className="inline-flex items-center gap-1.5 rounded-full border border-[var(--brand-line)] bg-white py-0.5 pl-0.5 pr-2.5 text-xs"><span className="grid h-5 w-5 place-items-center rounded-full text-xs font-semibold text-white" style={{ background: m.color }}>{m.name[0]}</span>{m.name}</span>)}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Pillars + channels */}
      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-[var(--brand-line)] p-4">
          <h2 className="text-lg font-semibold">Campuran konten bulan ini</h2>
          <p className="text-sm text-[var(--ink-3)]">Arif menjaga keseimbangan agar akun tidak terasa seperti iklan terus-menerus.</p>
          <div className="mt-4 grid gap-3">
            {PILLARS.map(([p, pct]) => {
              const c = pillarCount(p);
              const share = mixTotal ? Math.round((c / mixTotal) * 100) : 0;
              return (
                <div key={p} className="grid grid-cols-[100px_minmax(0,1fr)_96px] items-center gap-3 text-sm">
                  <span>{p}</span>
                  <span className="relative h-3 rounded-full bg-[var(--brand-soft)]">
                    <i className={`block h-full rounded-full ${p === "Penjualan" ? "bg-[var(--accent)]" : "bg-[var(--brand)]"}`} style={{ width: `${share}%` }} />
                    <i aria-hidden title={`Target ${pct}%`} className="absolute -top-1 h-5 w-0.5 rounded bg-[var(--ink-2)]" style={{ left: `${pct}%` }} />
                  </span>
                  <span className="text-right text-xs text-[var(--ink-3)]"><b className="text-[var(--ink)]">{share}%</b> / target {pct}%</span>
                </div>
              );
            })}
          </div>
          <p className="mt-3 text-xs text-[var(--ink-3)]">{mixTotal ? `${mixTotal} konten direncanakan bulan ini. Garis tegak = target.` : "Belum ada konten bulan ini. Garis tegak menunjukkan target tiap jenis konten."}</p>
        </div>
        <div className="rounded-2xl border border-[var(--brand-line)] p-4">
          <h2 className="text-lg font-semibold">Kanal dan tugasnya</h2>
          <p className="text-sm text-[var(--ink-3)]">Tidak semua kanal mengerjakan hal yang sama.</p>
          <div className="mt-2 flex flex-wrap gap-3 text-xs text-[var(--ink-3)]"><span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm border border-[var(--brand)] bg-[var(--brand-soft)]" />Kanal utama</span><span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm border border-[var(--accent)] bg-[#fff8e6]" />Tempat membeli</span></div>
          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
            {CHANNELS.map(([c, d, k]) => (
              <div key={c} className={`rounded-2xl border p-3 ${k === "main" ? "border-[var(--brand)] bg-[var(--brand-soft)]" : k === "sale" ? "border-[var(--accent)] bg-[#fff8e6]" : "border-[var(--brand-line)] bg-[var(--ground)]"}`}>
                <b className="block text-sm">{c}</b><span className="text-xs text-[var(--ink-3)]">{d}</span>
              </div>
            ))}
          </div>
        </div>
      </section>
        </div>
      </details>

      {isOps && (
        <details className="card">
          <summary className="cursor-pointer font-semibold">Riwayat kerja tim AI (hanya terlihat oleh pemilik/admin)</summary>
          <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
            <span className="badge">Kredit terpakai bulan ini: {fmtCredits(credit.used)}{credit.quota != null ? ` dari ${fmtCredits(credit.quota)}` : ""}</span>
            <form action={runWorkerNow.bind(null, slug)}><button className="btn-ghost">Minta tim mengerjakan sekarang</button></form>
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <tbody>
                {facts.jobs.slice(0, 12).map((j, i) => (
                  <tr key={i} className="border-t border-[var(--brand-line)]">
                    <td className="py-1.5">{memberByKind(j.kind)?.name ? <b>{memberByKind(j.kind)!.name}</b> : null} {jobSentence(j.kind, "queued") ?? j.kind}</td>
                    <td><span className={`badge ${j.status === "failed" ? "!bg-red-100 !text-red-700" : ""}`}>{JOB_STATUS[j.status] ?? j.status}</span></td>
                    <td className="max-w-md truncate text-xs text-red-600">{j.last_error}</td>
                    <td className="text-right text-xs text-[var(--ink-3)]">{fmtDay(j.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </>
  );
}

function FlowCard({ href, className, children }: { href: string | null; className: string; children: React.ReactNode }) {
  return href ? <Link href={href} className={className}>{children}</Link> : <div className={className}>{children}</div>;
}

function Stat({ icon, v, l, hint, href, hot }: { icon: React.ReactNode; v: string | number; l: string; hint: string; href?: string; hot?: boolean }) {
  const cls = `flex h-full flex-col rounded-2xl border bg-white p-4 ${hot ? "border-amber-300 ring-2 ring-amber-100" : "border-[var(--brand-line)]"}`;
  const body = (
    <>
      <span className="flex items-center gap-2 text-sm font-medium text-[var(--ink-2)]"><span className="grid h-7 w-7 place-items-center rounded-lg bg-[var(--brand-soft)] text-[var(--brand)]">{icon}</span>{l}</span>
      <b className="mt-2 block text-3xl font-bold tabular-nums text-[var(--ink)]">{v}</b>
      <span className="mt-0.5 block text-xs text-[var(--ink-3)]">{hint}</span>
    </>
  );
  return href ? <Link href={href} className={`${cls} transition-colors duration-150 hover:border-[var(--brand)]`}>{body}</Link> : <div className={cls}>{body}</div>;
}
