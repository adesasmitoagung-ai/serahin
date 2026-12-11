import Link from "next/link";
import { headers } from "next/headers";
import QRCode from "qrcode";
import { requireTenant } from "@/lib/tenant";
import { getPlaybook, intakeStats, daysUntil, addDays, fmtDate, rupiah, todayJkt, type Answers } from "@/lib/playbooks";
import { memberById, TWIN } from "@/lib/team";
import { Avatar } from "@/components/office";
import { StepToggle } from "@/components/step-toggle";
import { CopyButton } from "@/components/copy-button";
import { toggleStep } from "../launch-actions";

const who = (id?: string) => (!id ? undefined : id === "twin" ? TWIN : memberById(id));
const OWNER = { tim: "Tim Anda", ai: "Karyawan AI", bersama: "Bersama" } as const;

function Meter({ label, value, max, href, hint }: { label: string; value: number; max: number; href: string; hint: string }) {
  const pct = max ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <Link href={href} className="block rounded-xl border border-[var(--brand-line)] bg-white p-3 transition hover:border-[var(--brand)]">
      <div className="flex items-baseline justify-between gap-2"><span className="text-xs text-[var(--ink-3)]">{label}</span><b className="text-sm">{value}/{max || "–"}</b></div>
      <div className="mt-2 h-1.5 rounded-full bg-[var(--brand-soft)]"><div className="h-1.5 rounded-full bg-[var(--brand)]" style={{ width: `${pct}%` }} /></div>
      <div className="mt-1.5 text-xs text-[var(--ink-3)]">{hint}</div>
    </Link>
  );
}

export default async function Launch({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { supabase, tenant, branding } = await requireTenant(slug);
  const T = tenant.id;
  const pb = getPlaybook();
  const [ans, prog, contacts] = await Promise.all([
    supabase.from("intake_answers").select("question_key, answer").eq("tenant_id", T),
    supabase.from("playbook_progress").select("step_key").eq("tenant_id", T),
    supabase.from("contacts").select("segment, status, name, created_at, source").eq("tenant_id", T).order("created_at", { ascending: false }).limit(2000),
  ]);
  const a: Answers = Object.fromEntries((ans.data ?? []).map((r) => [r.question_key, r.answer]));
  const done = new Set((prog.data ?? []).map((r) => r.step_key));
  const cs = contacts.data ?? [];
  const seg = (s: string) => cs.filter((c) => c.segment === s);
  const rsvp = seg("rsvp"), arc = seg("arc");
  const stats = intakeStats(pb, a);

  const goal = a.event_date || branding.launch_date || "2026-12-27";
  const left = daysUntil(goal);
  const today = todayJkt();
  const cap = Number(a.event_capacity || 0);
  const arcTarget = Number(a.arc_copies || 30);
  const links = (a.sales_links ?? "").split(/\s+/).filter((l) => /^https?:\/\//.test(l));

  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  const rsvpUrl = `${origin}/acara/${slug}`;
  const qr = await QRCode.toString(rsvpUrl, { type: "svg", margin: 1, color: { dark: "#2a1520", light: "#ffffff" } });

  const steps = pb.steps.map((s) => ({ ...s, date: addDays(goal, s.day) }));
  const byDate = new Map<string, typeof steps>();
  for (const s of steps) byDate.set(s.date, [...(byDate.get(s.date) ?? []), s]);
  const stepDone = steps.filter((s) => done.has(s.key)).length;
  const toggle = toggleStep.bind(null, slug);
  const phase = left > 7 ? "Pra-launch" : left > 0 ? "Minggu launch" : left === 0 ? "Hari launch" : "Pasca-launch";

  return (
    <>
      <section className="card overflow-hidden !p-0">
        <div className="grid md:grid-cols-[1fr_auto]">
          <div className="p-6">
            <div className="eyebrow">{phase} · {a.book_title || "Launch buku"}</div>
            <h1 className="mt-1 text-2xl font-semibold md:text-3xl">
              {left > 0 ? <>{left} hari menuju launch</> : left === 0 ? "Hari ini launch!" : <>Hari ke-{-left} setelah launch</>}
            </h1>
            <p className="mt-1 text-sm text-[var(--ink-2)]">
              {fmtDate(goal, true)} {a.event_time ? `· ${a.event_time}` : ""} · {a.event_branch || "Gramedia (cabang belum diisi)"}
            </p>
            <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Meter label="Pertanyaan penting" value={stats.criticalDone} max={stats.criticalTotal} href={`/t/${slug}/pertanyaan`} hint="Jawaban dari tim Anda" />
              <Meter label="Tamu RSVP" value={rsvp.length} max={cap} href={`/t/${slug}/launch/acara`} hint={cap ? `Kapasitas ${cap}` : "Isi kapasitas di Pertanyaan"} />
              <Meter label="Ulasan pembaca awal" value={arc.filter((c) => c.status === "reviewed").length} max={arcTarget} href={`/t/${slug}/pembaca?s=arc`} hint={`${arc.length} pembaca diundang`} />
              <Meter label="Langkah launch" value={stepDone} max={steps.length} href="#rencana" hint="Rencana H-14 sampai H+7" />
            </div>
          </div>
          <div className="flex flex-col items-center justify-center gap-2 border-t border-[var(--brand-line)] bg-[var(--ground-2)] p-6 md:border-l md:border-t-0">
            <div className="w-36 rounded-xl bg-white p-2 shadow-sm" dangerouslySetInnerHTML={{ __html: qr }} />
            <div className="text-center text-xs text-[var(--ink-2)]">QR pendaftaran acara<br />untuk banner & Stories</div>
            <div className="flex gap-2"><CopyButton text={rsvpUrl} label="Salin link" /><a href={`/acara/${slug}`} target="_blank" className="btn-ghost !px-3 !py-1.5 text-xs">Buka</a></div>
          </div>
        </div>
      </section>

      <section className="card">
        <h2 className="h2">Rencana 3 tahap</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {pb.phases.map((p, i) => {
            const prevUntil = i === 0 ? null : pb.phases[i - 1].until;
            const now = -left <= (p.until ?? Infinity) && (prevUntil === null || -left > prevUntil);
            return (
              <div key={p.title} className={`rounded-2xl border p-4 ${now ? "border-[var(--brand)] bg-[var(--brand-soft)]/50" : "border-[var(--brand-line)]"}`}>
                <div className="text-xs text-[var(--ink-3)]">{now ? "Sekarang · " : ""}{p.when}</div>
                <div className="font-semibold">{p.title}</div>
                <ul className="mt-2 space-y-1 text-sm text-[var(--ink-2)]">{p.items.map((x) => <li key={x}>• {x}</li>)}</ul>
              </div>);
          })}
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl bg-[var(--ground-2)] p-3"><div className="text-xs text-[var(--ink-3)]">Tim ini setara dengan</div><b className="text-lg">{pb.value.equals}</b><div className="text-xs text-[var(--ink-2)]">{pb.value.equalsDetail}</div></div>
          <div className="rounded-xl bg-[var(--ground-2)] p-3"><div className="text-xs text-[var(--ink-3)]">Waktu yang Ibu perlukan</div><b className="text-lg">{pb.value.clientTime}</b><div className="text-xs text-[var(--ink-2)]">{pb.value.clientTimeDetail}</div></div>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card">
          <div className="flex items-center justify-between"><h2 className="h2">Penawaran launch</h2><Link href={`/t/${slug}/pertanyaan#jual`} className="text-xs text-[var(--brand)]">Ubah</Link></div>
          <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
            <div><dt className="text-xs text-[var(--ink-3)]">Harga normal</dt><dd className="font-semibold">{rupiah(a.book_price) || "—"}</dd></div>
            <div><dt className="text-xs text-[var(--ink-3)]">Harga pre-order</dt><dd className="font-semibold text-[var(--brand)]">{rupiah(a.book_preorder_price) || "—"}</dd></div>
            <div><dt className="text-xs text-[var(--ink-3)]">Pre-order</dt><dd>{a.preorder_open || "Belum diputuskan"}{a.preorder_until ? ` · s.d. ${fmtDate(a.preorder_until)}` : ""}</dd></div>
            <div><dt className="text-xs text-[var(--ink-3)]">Format</dt><dd>{a.book_formats || "—"}</dd></div>
            <div className="col-span-2"><dt className="text-xs text-[var(--ink-3)]">Bonus pembeli awal</dt><dd>{a.preorder_bonus || "—"}</dd></div>
          </dl>
          <div className="mt-4 flex flex-wrap gap-2">
            {links.length ? links.map((l) => <a key={l} href={l} target="_blank" rel="noreferrer" className="badge hover:underline">{new URL(l).hostname.replace("www.", "")}</a>)
              : <Link href={`/t/${slug}/pertanyaan#jual`} className="text-sm text-[var(--brand)] underline">Tambahkan link pembelian agar setiap konten punya tujuan beli</Link>}
          </div>
        </section>

        <section className="card">
          <div className="flex items-center justify-between"><h2 className="h2">Acara launch di Gramedia</h2><Link href={`/t/${slug}/launch/acara`} className="btn !px-3 !py-1.5 text-xs">Mode hari-H</Link></div>
          <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
            <div><dt className="text-xs text-[var(--ink-3)]">Lokasi</dt><dd>{a.event_branch || "—"}</dd></div>
            <div><dt className="text-xs text-[var(--ink-3)]">Waktu</dt><dd>{fmtDate(goal, true)} {a.event_time || ""}</dd></div>
            <div><dt className="text-xs text-[var(--ink-3)]">Stok di lokasi</dt><dd>{a.event_stock ? `${a.event_stock} eks.` : "—"}</dd></div>
            <div><dt className="text-xs text-[var(--ink-3)]">Bonus di lokasi</dt><dd>{a.event_bonus || "—"}</dd></div>
          </dl>
          <h3 className="mt-4 text-xs font-semibold text-[var(--ink-3)]">PENDAFTAR TERBARU</h3>
          <ul className="mt-2 space-y-1.5 text-sm">
            {rsvp.slice(0, 5).map((c, i) => <li key={i} className="flex justify-between"><span>{c.name}</span><span className="text-xs text-[var(--ink-3)]">{c.source === "walk_in" ? "datang langsung" : fmtDate(c.created_at.slice(0, 10))}</span></li>)}
            {!rsvp.length && <li className="text-[var(--ink-3)]">Belum ada. Bagikan QR/link di bio dan Stories.</li>}
          </ul>
        </section>
      </div>

      <section id="rencana" className="card scroll-mt-6">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div><h2 className="h2">Rencana launch hari demi hari</h2><p className="text-sm text-[var(--ink-3)]">Centang saat selesai. Karyawan AI mengerjakan bagiannya; tim Anda cukup bagian berlabel &quot;Tim Anda&quot;.</p></div>
          <span className="badge">{stepDone}/{steps.length} selesai</span>
        </div>
        <ol className="mt-4 space-y-4">
          {[...byDate.entries()].map(([date, list]) => {
            const d = daysUntil(date);
            const isToday = date === today;
            return (
              <li key={date} className="grid gap-2 md:grid-cols-[120px_1fr]">
                <div className={`text-sm ${isToday ? "font-semibold text-[var(--brand)]" : d < 0 ? "text-[var(--ink-3)]" : "text-[var(--ink-2)]"}`}>
                  {fmtDate(date, true)}<div className="text-xs">{list[0].day === 0 ? "Hari-H" : list[0].day < 0 ? `H${list[0].day}` : `H+${list[0].day}`}{isToday ? " · hari ini" : ""}</div>
                </div>
                <div className="space-y-2">
                  {list.map((s) => {
                    const m = who(s.agent);
                    const isDone = done.has(s.key);
                    const late = !isDone && d < 0;
                    return (
                      <div key={s.key} className={`flex gap-3 rounded-xl border p-3 ${isToday ? "border-[var(--brand)] bg-[var(--brand-soft)]/40" : late ? "border-amber-200 bg-amber-50/50" : "border-[var(--brand-line)]"}`}>
                        <StepToggle done={isDone} label={s.title} onToggle={toggle.bind(null, s.key)} />
                        <div className="min-w-0 flex-1">
                          <div className={`text-sm font-medium ${isDone ? "text-[var(--ink-3)] line-through" : ""}`}>{s.title}</div>
                          <div className="text-xs text-[var(--ink-3)]">{s.detail}</div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5 text-xs text-[var(--ink-3)]">
                          {m && <Avatar color={m.color} size={22} />}<span className="hidden sm:inline">{m ? m.name : OWNER[s.owner]}</span>
                        </div>
                      </div>);
                  })}
                </div>
              </li>);
          })}
        </ol>
      </section>

      <section className="card">
        <h2 className="h2">Kalender momen</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {pb.moments.map((m) => {
            const d = daysUntil(m.date);
            return (
              <div key={m.date} className={`rounded-xl border p-3 ${d < 0 ? "opacity-50" : ""} ${m.date === goal ? "border-[var(--brand)] bg-[var(--brand-soft)]" : "border-[var(--brand-line)]"}`}>
                <div className="text-xs text-[var(--ink-3)]">{fmtDate(m.date, true)}{d >= 0 ? ` · ${d === 0 ? "hari ini" : `${d} hari lagi`}` : ""}</div>
                <div className="font-medium">{m.label}</div><div className="text-xs text-[var(--ink-2)]">{m.idea}</div>
              </div>);
          })}
        </div>
      </section>
    </>
  );
}
