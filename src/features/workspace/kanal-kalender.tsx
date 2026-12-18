import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { KanalTabs } from "@/components/kanal-tabs";
import { FORMAT_LABEL } from "@/components/content-card";
import type { WorkspaceCtx } from "@/lib/workspace/context";
import { PLATFORMS, platformOf } from "@/lib/channels/platforms";
import { RencanaView } from "./rencana";

type Pub = { id: string; platform: string; scheduled_at: string; status: string; content_items: { hook: string | null } | null };
type Item = { id: string; plan_date: string; format: string; platforms: string[]; hook: string | null; status: string };

const DAY = 86_400_000;
const jkt = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const addDays = (ymd: string, n: number) => jkt(new Date(new Date(`${ymd}T12:00:00+07:00`).getTime() + n * DAY));
/** Senin dari minggu yang memuat tanggal kalender YYYY-MM-DD. */
const monday = (ymd: string) => addDays(ymd, -((new Date(`${ymd}T12:00:00Z`).getUTCDay() + 6) % 7));
const STATUS: Record<string, string> = { draft: "Siap", exported: "Diekspor", scheduled: "Terjadwal", published: "Tayang", failed: "Gagal" };

/**
 * Kalender minggu ini untuk semua platform: posting di antrean (per jam tayang) dan konten yang direncanakan Arif
 * (per tanggal rencana). Di bawahnya rencana harian untuk tanggal yang dipilih.
 */
export async function KalenderView({ ctx, searchParams }: { ctx: WorkspaceCtx; searchParams: { d?: string; w?: string } }) {
  const { supabase, tenant, base } = ctx;
  const today = jkt(new Date());
  const start = monday(searchParams.w && ISO.test(searchParams.w) ? searchParams.w : searchParams.d && ISO.test(searchParams.d) ? searchParams.d : today);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const end = addDays(start, 7);
  const [{ data: pubs }, { data: items }] = await Promise.all([
    supabase.from("publications").select("id, platform, scheduled_at, status, content_items(hook)").eq("tenant_id", tenant.id)
      .gte("scheduled_at", `${start}T00:00:00+07:00`).lt("scheduled_at", `${end}T00:00:00+07:00`).order("scheduled_at").limit(300),
    supabase.from("content_items").select("id, plan_date, format, platforms, hook, status").eq("tenant_id", tenant.id)
      .gte("plan_date", start).lt("plan_date", end).order("created_at").limit(300),
  ]);
  const P = (pubs ?? []) as unknown as Pub[];
  const I = (items ?? []) as unknown as Item[];
  const sel = searchParams.d && ISO.test(searchParams.d) ? searchParams.d : today;
  const label = (ymd: string, o: Intl.DateTimeFormatOptions) => new Date(`${ymd}T12:00:00+07:00`).toLocaleDateString("id-ID", { timeZone: "Asia/Jakarta", ...o });
  const range = `${label(start, { day: "numeric", month: "short" })} – ${label(addDays(start, 6), { day: "numeric", month: "short", year: "numeric" })}`;
  const total = P.length + I.length;
  return (
    <>
      <KanalTabs base={base} active="kalender" />
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">Kalender konten</h1>
          <p className="page-lead">Semua platform dalam satu kalender: rencana dari Arif dan posting yang sudah masuk antrean tayang.</p>
        </div>
        <div className="flex items-center gap-1">
          <Link href={`${base}/kanal?w=${addDays(start, -7)}`} className="btn-ghost !px-2.5" aria-label="Minggu sebelumnya"><ChevronLeft aria-hidden className="h-4 w-4" /></Link>
          <span className="min-w-44 text-center text-sm font-semibold tabular-nums text-[var(--ink)]">{range}</span>
          <Link href={`${base}/kanal?w=${addDays(start, 7)}`} className="btn-ghost !px-2.5" aria-label="Minggu berikutnya"><ChevronRight aria-hidden className="h-4 w-4" /></Link>
          {!days.includes(today) && <Link href={`${base}/kanal`} className="btn-ghost ml-1">Minggu ini</Link>}
        </div>
      </header>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--ink-3)]" aria-label="Warna platform">
        {PLATFORMS.map((p) => <li key={p.id} className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: p.color }} />{p.label}</li>)}
      </ul>
      <section aria-label={`Kalender ${range}`} className="grid gap-2 md:grid-cols-7">
        {days.map((d) => {
          const dp = P.filter((p) => jkt(new Date(p.scheduled_at)) === d);
          const di = I.filter((i) => i.plan_date === d);
          const isToday = d === today;
          return (
            <div key={d} className={`flex flex-col rounded-xl md:min-h-28 border bg-white p-2 ${isToday ? "border-[var(--brand)]" : "border-[var(--brand-line)]"}`}>
              <Link href={`${base}/kanal?w=${start}&d=${d}#rencana`} className={`flex items-baseline justify-between rounded-md px-1 text-xs hover:bg-[var(--brand-soft)] ${d === sel ? "font-semibold text-[var(--brand-ink)]" : "text-[var(--ink-3)]"}`}>
                <span>{label(d, { weekday: "short" })}</span>
                <span className={`tabular-nums ${isToday ? "rounded-full bg-[var(--brand)] px-1.5 font-semibold text-white" : "text-[var(--ink-2)]"}`}>{label(d, { day: "numeric" })}</span>
              </Link>
              <ul className="mt-1.5 space-y-1">
                {dp.map((p) => {
                  const pf = platformOf(p.platform);
                  return (
                    <li key={p.id} className="rounded-md bg-[var(--ground)] px-1.5 py-1 text-xs leading-snug">
                      <span className="flex items-center gap-1 text-[var(--ink-3)]">
                        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: pf?.color ?? "#999" }} />
                        <span className="tabular-nums">{new Date(p.scheduled_at).toLocaleTimeString("id-ID", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit" })}</span>
                        <span className={p.status === "failed" ? "font-semibold text-red-700" : p.status === "published" ? "text-emerald-700" : ""}>{STATUS[p.status] ?? p.status}</span>
                      </span>
                      <span className="line-clamp-2 text-[var(--ink)]">{p.content_items?.hook ?? pf?.label}</span>
                    </li>
                  );
                })}
                {di.map((i) => (
                  <li key={i.id} className="rounded-md border border-dashed border-[var(--brand-line)] px-1.5 py-1 text-xs leading-snug">
                    <span className="flex items-center gap-1 text-[var(--ink-3)]">
                      {i.platforms.slice(0, 4).map((p) => <span key={p} className="h-2 w-2 shrink-0 rounded-full" style={{ background: platformOf(p)?.color ?? "#999" }} />)}
                      <span>Rencana {FORMAT_LABEL[i.format]?.toLowerCase() ?? i.format}</span>
                    </span>
                    <span className="line-clamp-2 text-[var(--ink)]">{i.hook || "Ide sedang ditulis"}</span>
                  </li>
                ))}
              </ul>
              {!dp.length && !di.length && <span className="mt-auto hidden px-1 md:block text-xs text-[var(--ink-3)]/70">Kosong</span>}
            </div>
          );
        })}
      </section>
      {total === 0 && (
        <p className="text-sm text-[var(--ink-3)]">Minggu ini belum ada konten. Minta Arif menyusun rencana di bawah, atau <Link href={`${base}/produksi/buat`} className="font-semibold text-[var(--brand)] underline">buat konten sendiri</Link>.</p>
      )}
      <RencanaView ctx={ctx} searchParams={{ d: sel, w: start }} />
    </>
  );
}
