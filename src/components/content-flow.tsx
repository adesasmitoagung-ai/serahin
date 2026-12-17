import Link from "next/link";
import { CalendarCheck, CheckCircle2, ChevronRight, Clapperboard, Lightbulb, type LucideIcon } from "lucide-react";
import type { WorkspaceCtx } from "@/lib/workspace/context";
import { featureFor, featureVisible } from "@/lib/workspace/features";

export type FlowStep = "ide" | "studio" | "setuju" | "tayang";

const IN_STUDIO = ["idea", "pilih_angle", "scripting", "qc", "butuh_izin", "approved", "producing"];
const SHIPPED = ["ready", "scheduled", "published"];

/**
 * Satu pintu "Buat konten": empat langkah yang sama untuk semua tenant, dengan jumlah milik tenant ini.
 * Langkah yang fiturnya tidak aktif tetap tampil berlabel "Belum aktif" (fitur tidak disembunyikan).
 */
export async function ContentFlow({ ctx, current }: { ctx: WorkspaceCtx; current: FlowStep }) {
  const { supabase, tenant, base, active, features } = ctx;
  const open = (seg: string) => { const f = featureFor(seg); return !!f && featureVisible(f, active, features); };
  const count = (q: PromiseLike<{ count: number | null }>) => Promise.resolve(q).then((r) => r.count ?? 0, () => 0);
  const items = () => supabase.from("content_items").select("id", { count: "exact", head: true }).eq("tenant_id", tenant.id);
  const [ideas, studio, pending, shipped] = await Promise.all([
    open("ide-konten")
      ? count(supabase.from("content_packages").select("id", { count: "exact", head: true }).eq("tenant_id", tenant.id).in("status", ["dibuat", "draf", "disetujui"]))
      : Promise.resolve(0),
    count(items().in("status", IN_STUDIO)),
    count(items().eq("status", "pending_approval")),
    count(items().in("status", SHIPPED)),
  ]);
  const steps: { key: FlowStep; n: number; title: string; who: string; seg: string; href: string; icon: LucideIcon; stat: string }[] = [
    { key: "ide", n: 1, title: "Ide konten", who: "Arif & Sekar", seg: "ide-konten", href: `${base}/ide-konten`, icon: Lightbulb, stat: `${ideas} paket ide` },
    { key: "studio", n: 2, title: "Racik di Studio", who: "Sekar, Tari & Dimas", seg: "produksi", href: `${base}/produksi/buat`, icon: Clapperboard, stat: `${studio} sedang diproses` },
    { key: "setuju", n: 3, title: "Persetujuan Anda", who: "Anda", seg: "approval", href: `${base}/approval`, icon: CheckCircle2, stat: `${pending} menunggu` },
    { key: "tayang", n: 4, title: "Jadwal & Instagram", who: "Nathan", seg: "jadwal", href: `${base}/jadwal`, icon: CalendarCheck, stat: `${shipped} siap / tayang` },
  ];
  return (
    <nav aria-label="Alur buat konten" className="rounded-2xl border border-[var(--brand-line)] bg-white p-3 md:p-4">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2 px-1">
        <span className="text-xs font-semibold uppercase tracking-wide text-[var(--ink-3)]">Alur buat konten</span>
        <span className="text-xs text-[var(--ink-3)]">Semua fakta diambil dari dokumen bisnis Anda sendiri</span>
      </div>
      <ol className="grid grid-cols-2 gap-2 md:grid-cols-4">
        {steps.map((s, i) => {
          const on = open(s.seg);
          const now = s.key === current;
          const body = (
            <>
              <span className={`hidden h-9 w-9 shrink-0 place-items-center rounded-xl md:grid ${now ? "bg-[var(--brand)] text-white" : "bg-[var(--brand-soft)] text-[var(--brand)]"}`}>
                <s.icon aria-hidden className="h-[18px] w-[18px]" strokeWidth={1.9} />
              </span>
              <span className="min-w-0">
                <span className="block text-xs text-[var(--ink-3)]">Langkah {s.n}<span className="hidden md:inline"> · {s.who}</span></span>
                <span className="block text-sm font-semibold leading-snug md:truncate text-[var(--ink)]">{s.title}</span>
                <span className={`block text-xs ${on ? "tabular-nums text-[var(--ink-2)]" : "text-[var(--ink-3)]"}`}>{on ? s.stat : "Belum aktif"}</span>
              </span>
            </>
          );
          const cls = `relative flex h-full items-center gap-3 rounded-xl border p-2.5 ${now ? "border-[var(--brand)] bg-[var(--brand-soft)]/50" : "border-transparent"}`;
          return (
            <li key={s.key} className="relative">
              {on
                ? <Link href={s.href} aria-current={now ? "step" : undefined} className={`${cls} transition-colors hover:border-[var(--brand-line)] hover:bg-[var(--ground)]`}>{body}</Link>
                : <div className={`${cls} opacity-60`} title="Fitur ini belum aktif di workspace Anda">{body}</div>}
              {i < steps.length - 1 && (
                <ChevronRight aria-hidden className="absolute -right-2.5 top-1/2 hidden h-4 w-4 -translate-y-1/2 text-[var(--ink-3)] md:block" />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
