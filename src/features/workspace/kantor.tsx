import Link from "next/link";
import type { WorkspaceCtx } from "@/lib/workspace/context";
import { dailySlots } from "@/lib/agents/slots";
import { employee } from "@/lib/workforce/catalog";
import { capabilitiesFor } from "@/lib/workforce/capability-state";
import { creditStatus, fmtCredits, loadCapabilityFacts } from "@/lib/workforce/tenant-capabilities";
import { ROOMS, TEAM as ALL_TEAM, TWIN, liveState, jobSentence, memberByKind, memberById, type Facts } from "@/lib/team";
import { Office, AutoRefresh, Avatar, type DeskVM } from "@/components/office";
import { runWorkerNow, sendBrief } from "@/app/t/[slug]/actions";
import { FORMAT_LABEL } from "@/components/content-card";
import { getPlaybook, intakeStats, fmtDate } from "@/lib/playbooks";

const TZ = "Asia/Jakarta";
const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString("id-ID", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
const fmtDay = (iso: string) => new Date(iso).toLocaleString("id-ID", { timeZone: TZ, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

const PILLARS = [["Inspirasi", 30], ["Edukasi", 25], ["Cerita", 20], ["Bukti sosial", 15], ["Penjualan", 10]] as const;
const CHANNELS = [
  ["Instagram", "Awareness, cerita, komunitas", "main"], ["TikTok", "Ditemukan lewat video pendek", "main"],
  ["Facebook", "Komunitas, audiens 30+", ""], ["LinkedIn", "Kredibilitas penulis", ""], ["YouTube", "Interview & diskusi buku", ""],
  ["Landing page", "Info buku & pembelian", "sale"], ["WhatsApp", "Pertanyaan & tindak lanjut", "sale"], ["Marketplace", "Transaksi", "sale"],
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
    supabase.from("content_items").select("status, pillar, plan_date, format").eq("tenant_id", T),
    supabase.from("signals").select("source_type").eq("tenant_id", T).limit(5000),
    supabase.from("kb_documents").select("status, chunk_count").eq("tenant_id", T),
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
    id: m.id, name: m.name, role: m.role, room, color: m.color, job: m.job, how: m.how, ...liveState(m, facts),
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
    const m = memberByKind(j.kind); const s = jobSentence(j.kind, j.status);
    if (m && s) feed.push({ at: j.created_at, who: m.id, text: s });
  }
  for (const a of approvals.data ?? []) feed.push({ at: a.created_at, who: a.decision === "approved" ? "yoga" : "sekar", text: a.decision === "approved" ? "menerima naskah yang disetujui Ibu" : "menerima catatan revisi dari Ibu" });
  for (const b of briefRows.slice(0, 10)) feed.push({ at: b.created_at, who: b.agent, text: "menerima arahan baru dari Ibu" });
  feed.sort((a, b) => b.at.localeCompare(a.at));

  const target = dailySlots((cfg.data?.quotas ?? {}) as Record<string, unknown>).length;
  const readyToday = itemRows.filter((i) => i.plan_date === today && ["ready", "scheduled", "published"].includes(i.status)).length;
  const hour = Number(new Date().toLocaleString("en-US", { timeZone: TZ, hour: "numeric", hourCycle: "h23" }));
  const greet = hour < 11 ? "Selamat pagi" : hour < 15 ? "Selamat siang" : hour < 19 ? "Selamat sore" : "Selamat malam";
  const name = branding.display_name || "Ibu";
  const launchDays = branding.launch_date ? Math.ceil((Date.parse(branding.launch_date + "T00:00:00+07:00") - Date.parse(today + "T00:00:00+07:00")) / 864e5) : null;

  const line = [
    ["Riset", sig.book + sig.viral + sig.conversation, "topik terkumpul", "laras"],
    ["Naskah", (byStatus.idea ?? 0) + (byStatus.scripting ?? 0) + (byStatus.qc ?? 0), "sedang disiapkan", "sekar"],
    ["Persetujuan", byStatus.pending_approval ?? 0, "menunggu Ibu", "tari"],
    ["Video", (byStatus.approved ?? 0) + (byStatus.producing ?? 0) + (byStatus.ready ?? 0), "diproduksi / siap", "dimas"],
    ["Tayang", facts.publications.scheduled + facts.publications.published, "terjadwal / tayang", "yoga"],
    ["Closing", facts.contacts?.wa_list ?? 0, "di daftar WhatsApp", "rani"],
  ] as const;

  // Video Studio: posisi tiap video di jalur angle → naskah → persetujuan → produksi → siap.
  const studioRows = itemRows.filter((i) => i.format === "video_scenes");
  const sc = (...st: string[]) => studioRows.filter((i) => st.includes(i.status)).length;
  const studioLine = [
    ["Pilih angle", sc("pilih_angle"), "menunggu pilihan Anda", "pilih"],
    ["Naskah & cek", sc("idea", "scripting", "qc"), "Sekar menulis, Tari memeriksa", ""],
    ["Butuh izin biaya", sc("butuh_izin"), "di atas batas kredit per video", "izin"],
    ["Persetujuan", sc("pending_approval"), "menunggu keputusan", "setuju"],
    ["Produksi", sc("approved", "producing"), "suara + gambar + susun video", ""],
    ["Siap tayang", sc("ready", "scheduled", "published"), "bisa diunduh di Studio", ""],
  ] as const;
  const studioFailed = sc("failed");

  const month = itemRows.filter((i) => String(i.plan_date) >= monthStart);
  const mixTotal = month.length;
  const pillarCount = (p: string) => month.filter((i) => (i.pillar ?? "").toLowerCase().includes(p.toLowerCase().split(" ")[0])).length;
  const isOps = ["owner", "admin"].includes(role);

  return (
    <>
      <AutoRefresh />
      {/* Claim Library kosong: hanya peringatan, produksi tidak diblok. Isi aturan adalah keputusan tenant. */}
      {!claimRules.error && !claimRules.count && (
        <p role="status" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <b>Aturan klaim belum diisi.</b> Tim AI tidak menambah larangan sendiri, jadi semua klaim akan lolos pemeriksaan aturan.{" "}
          <Link href={`${base}/aturan`} className="font-medium underline">Isi aturan klaim</Link>
        </p>
      )}
      {/* Hero */}
      <section className="grid gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:items-end">
        <div>
          <div className="flex items-center gap-3">
            <span className="rounded-full border-[3px] border-[var(--accent)]"><Avatar color="#c2186f" photo={branding.author_photo_url} size={60} /></span>
            {bookTitle && (
              <div aria-label={`Sampul buku ${bookTitle}`} className="relative flex h-[88px] w-16 -rotate-3 flex-col justify-end rounded-[3px_6px_6px_3px] bg-[linear-gradient(160deg,#ff3ea5,#e0007a)] p-1.5 text-white shadow-[4px_6px_0_#0003]">
                <b className="text-[13px] font-bold uppercase leading-[0.95]">{bookTitle}</b>
              </div>)}
            <span className="eyebrow">Kantor tim pemasaran {tenant.name}</span>
          </div>
          <h1 className="mt-3 text-3xl font-semibold leading-tight text-[var(--ink)] md:text-4xl">
            {greet}, {name}. {working > 0 ? `${working} karyawan Ibu sedang bekerja.` : `${active} karyawan Ibu sudah siap bekerja.`}
          </h1>
          <p className="mt-2 max-w-2xl text-[var(--ink-2)]">Setiap kartu adalah satu karyawan AI dengan tugasnya sendiri. Klik siapa saja untuk melihat apa yang sedang dikerjakan, cara kerjanya, dan memberi arahan langsung.</p>
          <details className="mt-2 max-w-2xl text-sm">
            <summary className="cursor-pointer font-medium text-[var(--brand)]">Bagaimana tim ini bekerja?</summary>
            <p className="mt-2 rounded-xl border-l-4 border-[var(--brand)] bg-white p-3 text-[var(--ink-2)]">Tim dibagi tiga ruangan seperti agensi: <b>Riset &amp; Strategi</b> menentukan apa yang perlu dibicarakan, <b>Studio Produksi</b> membuat naskah dan video dengan wajah serta suara penulis, dan <b>Distribusi &amp; Penjualan</b> menayangkan, membalas DM/WhatsApp, dan mengarahkan pembaca ke link beli. Semua yang tayang atas nama Ibu menunggu persetujuan Ibu dulu, dan operator manusia dari tim kami mengawasi semuanya.</p>
          </details>
        </div>
        <div className="grid grid-cols-2 gap-3 rounded-3xl bg-[var(--brand)] p-5 text-white">
          <Kpi v={readyToday} l={`konten selesai hari ini (target ${target || "–"})`} />
          <Kpi v={byStatus.pending_approval ?? 0} l="menunggu persetujuan Ibu" href={`${base}/approval`} />
          <Kpi v={ideasToday.count ?? 0} l="ide konten baru dari riset" />
          <Kpi v={doneToday.count ?? 0} l="tugas diselesaikan hari ini" />
          {launchDays !== null && (
            <div className="col-span-2 flex items-center justify-between border-t border-white/25 pt-3">
              <span className="text-sm text-white/85">{branding.launch_label || "Menuju launch"}</span>
              <b className="text-2xl">{launchDays > 0 ? `${launchDays} hari lagi` : launchDays === 0 ? "Hari ini" : "Sudah launch"}</b>
            </div>
          )}
        </div>
      </section>

      {ask.openCritical.length > 0 && (
        <section className="card flex flex-col gap-4 border-[var(--brand)] md:flex-row md:items-center">
          <div className="flex -space-x-3">
            {[...new Set(ask.openCritical.slice(0, 3).flatMap((q) => q.usedBy))].slice(0, 4).map((id) => {
              const m = id === "twin" ? TWIN : memberById(id);
              return m ? <Avatar key={id} color={m.color} size={40} /> : null;
            })}
          </div>
          <div className="min-w-0 flex-1">
            <div className="font-semibold">Tim AI butuh {ask.openCritical.length} jawaban penting dari {name} & tim</div>
            <ul className="mt-1 space-y-0.5 text-sm text-[var(--ink-2)]">
              {ask.openCritical.slice(0, 3).map((q) => (
                <li key={q.key}>• {q.label}{q.due ? <span className="text-[var(--ink-3)]"> · sebelum {fmtDate(q.due)}</span> : null}</li>))}
            </ul>
          </div>
          <Link href={`${base}/pertanyaan`} className="btn shrink-0">Jawab sekarang ({ask.pct}% terisi)</Link>
        </section>
      )}

      <Office base={base} rooms={ROOMS} desks={desks} twin={twinOn ? twin : null} photo={branding.author_photo_url}
        canBrief={["owner", "admin", "approver", "editor"].includes(role)} sendBrief={sendBrief.bind(null, slug)} />

      {/* Production line + feed */}
      <section className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="card">
          <h2 className="text-lg font-semibold">Jalur produksi hari ini</h2>
          <p className="text-sm text-[var(--ink-3)]">Satu ide berjalan melewati 6 meja sampai menjadi penjualan.</p>
          <ol className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-6">
            {line.map(([t, v, w, who], i) => (
              <li key={t} className="relative flex min-h-[104px] flex-col rounded-2xl border border-[var(--brand-line)] bg-[var(--ground)] p-3">
                <div className="text-sm font-semibold">{t}</div>
                <b className={`block text-2xl font-semibold ${v > 0 ? "text-[var(--brand)]" : "text-[var(--ink)]"}`}>{v}</b>
                <div className="mt-auto text-xs leading-snug text-[var(--ink-3)]">{w} · {memberById(who)?.name}</div>
                {i < line.length - 1 && <span aria-hidden className="absolute -right-[9px] top-1/2 z-10 hidden h-2 w-2 -translate-y-1/2 rotate-45 border-r-2 border-t-2 border-[var(--brand)] xl:block" />}
              </li>
            ))}
          </ol>
          <div className="mt-5 rounded-2xl border border-[var(--brand-line)] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold">Video Studio</h3>
              <Link href={`${base}/produksi/buat`} className="text-sm font-medium text-[var(--brand)]">+ Buat video</Link>
            </div>
            {studioRows.length === 0 ? (
              <p className="mt-1 text-sm text-[var(--ink-3)]">Belum ada video Studio. Pilih tujuan dan durasi, tim AI menyiapkan angle, naskah per scene, suara narator, dan videonya.</p>
            ) : (
              <>
                <ol className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
                  {studioLine.map(([t, v, w, act]) => {
                    const hot = v > 0 && act !== "";
                    const href = act === "setuju" ? `${base}/approval?f=video` : act ? `${base}/produksi/buat` : `${base}/produksi${t === "Produksi" ? "?t=proses" : ""}`;
                    return (
                      <li key={t}>
                        <Link href={href} className={`flex h-full flex-col rounded-xl border p-2.5 hover:border-[var(--brand)] ${hot ? "border-amber-300 bg-amber-50" : "border-[var(--brand-line)] bg-[var(--ground)]"}`}>
                          <span className="text-xs font-semibold">{t}</span>
                          <b className={`text-xl ${v > 0 ? (hot ? "text-amber-800" : "text-[var(--brand)]") : "text-[var(--ink)]"}`}>{v}</b>
                          <span className="mt-auto text-[11px] leading-snug text-[var(--ink-3)]">{w}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ol>
                {studioFailed > 0 && (
                  <p className="mt-2 text-sm text-red-700">{studioFailed} video gagal diproduksi. <Link href={`${base}/produksi?t=gagal`} className="underline">Lihat dan render ulang</Link>.</p>
                )}
              </>
            )}
          </div>
          {pending.data && pending.data.length > 0 && (
            <div className="mt-5">
              <div className="flex items-center justify-between"><h3 className="font-semibold">Menunggu persetujuan Ibu</h3><Link href={`${base}/approval`} className="text-sm font-medium text-[var(--brand)]">Lihat semua →</Link></div>
              <div className="mt-2 grid gap-2 md:grid-cols-3">
                {pending.data.map((p) => (
                  <Link key={p.id} href={`${base}/approval`} className="rounded-2xl border border-[var(--brand-line)] bg-[var(--ground)] p-3 hover:border-[var(--brand)]">
                    <div className="text-xs text-[var(--ink-3)]">{FORMAT_LABEL[p.format] ?? p.format} · {(p.platforms as string[]).join(", ")}</div>
                    <div className="mt-1 line-clamp-3 font-medium">{p.hook}</div>
                    <span className="badge mt-2">{p.pillar}</span>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>
        <div className="card">
          <div className="flex items-baseline justify-between"><h2 className="text-lg font-semibold">Aktivitas tim</h2><span className="text-xs text-[var(--ink-3)]">diperbarui otomatis</span></div>
          {feed.length === 0
            ? <p className="mt-4 text-sm text-[var(--ink-3)]">Belum ada aktivitas. Begitu isi buku diunggah, Laras mulai mempelajarinya dan aktivitas tim muncul di sini.</p>
            : <ul className="mt-3 max-h-96 divide-y divide-[var(--brand-line)] overflow-y-auto">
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

      {/* Reader journey */}
      <section className="card">
        <h2 className="text-lg font-semibold">Perjalanan pembaca: dari kenal sampai membeli</h2>
        <details className="mt-1 text-sm"><summary className="cursor-pointer font-medium text-[var(--brand)]">Kenapa dibagi tiga tahap?</summary>
          <p className="mt-2 max-w-3xl text-[var(--ink-2)]">Orang jarang membeli buku saat pertama kali melihatnya. Mereka perlu <b>kenal</b> (kutipan dan cerita penulis), lalu <b>merasa terhubung</b> (cuplikan bab, review, live Q&amp;A), baru <b>membeli</b> (penawaran launch, WhatsApp, marketplace). Setiap tahap punya karyawan dan ukuran keberhasilannya sendiri.</p></details>
        <div className="mt-4 grid gap-3">
          {([
            ["tofu", "Kenal", "Ditemukan", "Reels, kutipan buku, perkenalan penulis, cerita di balik buku, liputan media.", "Jangkauan, penonton video, kunjungan profil"],
            ["mofu", "Terhubung", "Membangun kedekatan", "Cuplikan bab, carousel insight, interview & podcast, review pembaca, live Q&A, landing page.", "Disimpan & dibagikan, klik link, pertanyaan masuk"],
            ["bofu", "Membeli", "Mendorong pembelian", "Penawaran launch, edisi tanda tangan, testimoni, retargeting, link marketplace, ajakan WhatsApp.", "Klik beli, pembelian, biaya per pembelian"],
          ] as const).map(([k, s, t, a, kpi], i) => (
            <div key={k} className="grid gap-3 rounded-2xl border border-[var(--brand-line)] bg-[var(--ground)] p-4 md:grid-cols-[180px_minmax(0,1fr)_220px] md:items-center md:gap-5">
              <div>
                <div className="eyebrow">{i + 1} · {s}</div>
                <h3 className="text-lg font-semibold leading-tight">{t}</h3>
              </div>
              <div>
                <p className="text-sm text-[var(--ink-2)]">{a}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {TEAM.filter((m) => m.stage === k).map((m) => <span key={m.id} className="inline-flex items-center gap-1.5 rounded-full border border-[var(--brand-line)] bg-white py-0.5 pl-0.5 pr-2.5 text-xs"><span className="grid h-5 w-5 place-items-center rounded-full text-[10px] font-semibold text-white" style={{ background: m.color }}>{m.name[0]}</span>{m.name}</span>)}
                </div>
              </div>
              <ul className="grid gap-1 text-xs">
                {kpi.split(", ").map((x) => <li key={x} className="flex justify-between gap-2 border-b border-dashed border-[var(--brand-line)] pb-1"><span className="text-[var(--ink-2)]">{x[0].toUpperCase() + x.slice(1)}</span><b className="text-[var(--ink-3)]">–</b></li>)}
                <li className="pt-0.5 text-[11px] text-[var(--ink-3)]">Terisi otomatis setelah akun terhubung.</li>
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* Pillars + channels */}
      <section className="grid gap-4 lg:grid-cols-2">
        <div className="card">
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
        <div className="card">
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

      {isOps && (
        <details className="card">
          <summary className="cursor-pointer font-semibold">Detail operasional (hanya terlihat oleh pemilik/admin)</summary>
          <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
            <span className="badge">Kredit terpakai bulan ini: {fmtCredits(credit.used)}{credit.quota != null ? ` dari ${fmtCredits(credit.quota)}` : ""}</span>
            <form action={runWorkerNow.bind(null, slug)}><button className="btn-ghost">Jalankan antrian sekarang</button></form>
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <tbody>
                {facts.jobs.slice(0, 12).map((j, i) => (
                  <tr key={i} className="border-t border-[var(--brand-line)]">
                    <td className="py-1.5">{j.kind}</td>
                    <td><span className={`badge ${j.status === "failed" ? "!bg-red-100 !text-red-700" : ""}`}>{j.status}</span></td>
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

function Kpi({ v, l, href }: { v: string | number; l: string; href?: string }) {
  const body = <div><b className="block text-3xl font-semibold">{v}</b><span className="text-sm text-white/85">{l}</span></div>;
  return href ? <Link href={href} className="rounded-xl hover:bg-white/10">{body}</Link> : body;
}
