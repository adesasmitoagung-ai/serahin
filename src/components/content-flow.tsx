import Link from "next/link";
import type { WorkspaceCtx } from "@/lib/workspace/context";
import { featureFor, featureVisible } from "@/lib/workspace/features";

export type FlowStep = "ide" | "studio" | "setuju" | "tayang";

const IN_STUDIO = ["idea", "pilih_angle", "scripting", "qc", "butuh_izin", "approved", "producing"];
const SHIPPED = ["ready", "scheduled", "published"];

/**
 * Satu pintu "Buat konten": empat langkah yang sama untuk semua tenant, dengan jumlah milik tenant ini.
 * Langkah yang fiturnya tidak aktif tetap tampil berlabel "Belum aktif" (fitur tidak disembunyikan).
 * Desktop: langkah bernomor tersambung garis, lengkap dengan karyawan AI penanggung jawabnya.
 * HP: satu baris ringkas (nomor, nama pendek, jumlah) supaya isi halaman langsung terlihat.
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
  const steps: { key: FlowStep; n: number; title: string; short: string; who: string; seg: string; href: string; stat: string; brief: string }[] = [
    { key: "ide", n: 1, title: "Ide konten", short: "Ide", who: "Arif & Sekar", seg: "ide-konten", href: `${base}/ide-konten`, stat: `${ideas} paket ide`, brief: `${ideas} paket` },
    { key: "studio", n: 2, title: "Racik di Studio", short: "Studio", who: "Sekar, Tari & Dimas", seg: "produksi", href: `${base}/produksi/buat`, stat: `${studio} sedang diproses`, brief: `${studio} diproses` },
    { key: "setuju", n: 3, title: "Persetujuan Anda", short: "Setujui", who: "Anda", seg: "approval", href: `${base}/approval`, stat: `${pending} menunggu`, brief: `${pending} antre` },
    { key: "tayang", n: 4, title: "Kanal & Publikasi", short: "Tayang", who: "Nathan", seg: "kanal/antrean", href: `${base}/kanal/antrean`, stat: `${shipped} siap atau tayang`, brief: `${shipped} siap` },
  ];
  return (
    <nav aria-label="Alur buat konten" className="rounded-2xl border border-[var(--brand-line)] bg-white px-3 pb-3 pt-2.5 md:px-5 md:pb-4 md:pt-3.5">
      <div className="flex items-baseline justify-between gap-2 px-1">
        <span className="text-sm font-semibold text-[var(--ink)]">Alur buat konten</span>
        <span className="text-[11px] text-[var(--ink-3)] md:text-xs">
          <span className="md:hidden">Fakta hanya dari dokumen Anda</span>
          <span className="hidden md:inline">Semua fakta diambil dari dokumen bisnis Anda sendiri</span>
        </span>
      </div>
      <ol className="mt-2.5 grid grid-cols-4 md:mt-3">
        {steps.map((s, i) => {
          const on = open(s.seg);
          const now = s.key === current;
          const dot = now
            ? "bg-[var(--brand)] text-white"
            : on ? "border border-[var(--brand-line)] bg-white text-[var(--brand)]" : "border border-dashed border-[var(--ink-3)]/50 bg-white text-[var(--ink-3)]";
          const body = (
            <>
              <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-[13px] font-semibold tabular-nums ${dot}`}>{s.n}</span>
              <span className="mt-1.5 block min-w-0 md:mt-2">
                <span className={`block truncate text-[13px] font-semibold leading-tight md:text-sm ${now ? "text-[var(--brand-ink)]" : "text-[var(--ink)]"}`}>
                  <span className="md:hidden">{s.short}</span><span className="hidden md:inline">{s.title}</span>
                </span>
                <span className="hidden truncate text-xs text-[var(--ink-3)] md:block">{s.who}</span>
                <span className={`block truncate text-[11px] md:text-xs ${on ? "tabular-nums text-[var(--ink-2)]" : "text-[var(--ink-3)]"}`}>
                  {on ? <><span className="md:hidden">{s.brief}</span><span className="hidden md:inline">{s.stat}</span></> : "Belum aktif"}
                </span>
              </span>
            </>
          );
          return (
            <li key={s.key} className="relative min-w-0 pr-2">
              {i < steps.length - 1 && <span aria-hidden className="absolute left-10 right-1 top-4 h-px bg-[var(--brand-line)]" />}
              {on
                ? <Link href={s.href} aria-current={now ? "step" : undefined} className="relative block rounded-lg px-1 py-0.5 transition-colors hover:bg-[var(--ground)]">{body}</Link>
                : <div className="relative px-1 py-0.5" title="Fitur ini belum aktif di workspace Anda">{body}</div>}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
