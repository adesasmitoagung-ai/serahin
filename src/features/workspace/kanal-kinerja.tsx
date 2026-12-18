import Link from "next/link";
import { KanalTabs } from "@/components/kanal-tabs";
import type { WorkspaceCtx } from "@/lib/workspace/context";
import { PLATFORMS } from "@/lib/channels/platforms";

type Pub = { platform: string; status: string; scheduled_at: string | null; metrics: Record<string, unknown> | null };
const METRICS: [string, string][] = [["views", "Ditonton"], ["reach", "Jangkauan"], ["likes", "Suka"], ["comments", "Komentar"], ["saves", "Disimpan"], ["shares", "Dibagikan"]];
const fmt = (n: number) => n.toLocaleString("id-ID");
/** Batas 30 hari, dihitung di luar render (aturan kemurnian komponen). */
const since30 = () => new Date(Date.now() - 30 * 86_400_000).toISOString();

/**
 * Kinerja per platform dari data nyata tenant (tabel publications): jumlah tayang, terjadwal, gagal, dan angka
 * insight yang sudah tercatat di kolom metrics. Insight otomatis dan pencocokan lead per posting belum tersambung,
 * jadi ditulis apa adanya, tidak disimulasikan.
 */
export async function KinerjaView({ ctx }: { ctx: WorkspaceCtx }) {
  const { supabase, tenant, base } = ctx;
  const since = since30();
  const { data } = await supabase.from("publications").select("platform, status, scheduled_at, metrics")
    .eq("tenant_id", tenant.id).gte("created_at", since).limit(2000);
  const pubs = (data ?? []) as unknown as Pub[];
  const n = (rows: Pub[], s: string) => rows.filter((p) => p.status === s).length;
  const sum = (rows: Pub[], k: string) => rows.reduce((t, p) => t + (typeof p.metrics?.[k] === "number" ? (p.metrics[k] as number) : 0), 0);
  const anyMetrics = METRICS.some(([k]) => sum(pubs, k) > 0);
  const rows = PLATFORMS.filter((p) => p.db).map((p) => ({ p, list: pubs.filter((x) => x.platform === p.id) }));
  return (
    <>
      <KanalTabs base={base} active="kinerja" />
      <header>
        <h1 className="page-title">Kinerja 30 hari terakhir</h1>
        <p className="page-lead">Berapa yang tayang di tiap platform, mana yang gagal, dan hasil yang sudah tercatat.</p>
      </header>
      <section className="grid grid-cols-2 gap-3 md:grid-cols-4" aria-label="Ringkasan">
        {[["Tayang", n(pubs, "published")], ["Terjadwal", n(pubs, "scheduled")], ["Siap dijadwalkan", n(pubs, "draft") + n(pubs, "exported")], ["Gagal", n(pubs, "failed")]].map(([label, v]) => (
          <div key={label as string} className="card !p-4">
            <div className="stat-label">{label}</div>
            <div className={`mt-1 text-2xl font-bold tabular-nums ${label === "Gagal" && (v as number) > 0 ? "text-red-700" : "text-[var(--ink)]"}`}>{fmt(v as number)}</div>
          </div>
        ))}
      </section>
      <section className="card overflow-x-auto !p-0">
        <table className="w-full min-w-[560px] text-sm">
          <caption className="px-4 pt-4 text-left font-semibold text-[var(--ink)]">Per platform</caption>
          <thead className="text-left text-xs text-[var(--ink-3)]">
            <tr><th className="px-4 py-2 font-medium">Platform</th><th className="font-medium">Tayang</th><th className="font-medium">Terjadwal</th><th className="font-medium">Gagal</th>{anyMetrics && METRICS.map(([, l]) => <th key={l} className="font-medium">{l}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map(({ p, list }) => (
              <tr key={p.id} className="border-t border-[var(--brand-line)]">
                <th scope="row" className="px-4 py-2.5 text-left font-semibold"><span className="inline-flex items-center gap-2"><span className="h-2 w-2 rounded-full" style={{ background: p.color }} />{p.label}</span></th>
                <td className="tabular-nums">{n(list, "published")}</td>
                <td className="tabular-nums">{n(list, "scheduled")}</td>
                <td className={`tabular-nums ${n(list, "failed") ? "font-semibold text-red-700" : ""}`}>{n(list, "failed")}</td>
                {anyMetrics && METRICS.map(([k]) => <td key={k} className="tabular-nums">{sum(list, k) ? fmt(sum(list, k)) : "-"}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
        {!pubs.length && <p className="px-4 pb-4 text-sm text-[var(--ink-3)]">Belum ada posting dalam 30 hari terakhir. Angka muncul setelah konten masuk <Link href={`${base}/kanal/antrean`} className="font-semibold text-[var(--brand)] underline">Antrean tayang</Link>.</p>}
      </section>
      <section className="grid gap-3 md:grid-cols-2" aria-label="Menyusul">
        <div className="rounded-2xl border border-dashed border-[var(--brand-line)] bg-white p-4">
          <div className="flex items-center gap-2"><h2 className="font-semibold text-[var(--ink)]">Insight otomatis per posting</h2><span className="rounded-full bg-[var(--ground-2)] px-2 text-xs font-semibold text-[var(--ink-3)]">Belum terhubung</span></div>
          <p className="mt-1 text-sm text-[var(--ink-2)]">Jumlah tonton, suka, dan simpan ditarik sendiri dari Instagram dan platform lain setelah sambungan resmi atau perantara aktif.</p>
        </div>
        <div className="rounded-2xl border border-dashed border-[var(--brand-line)] bg-white p-4">
          <div className="flex items-center gap-2"><h2 className="font-semibold text-[var(--ink)]">Lead per posting</h2><span className="rounded-full bg-[var(--ground-2)] px-2 text-xs font-semibold text-[var(--ink-3)]">Belum terhubung</span></div>
          <p className="mt-1 text-sm text-[var(--ink-2)]">Setiap posting sudah membawa kode pelacak. Pencocokan otomatis kode itu dengan chat WhatsApp di Leads &amp; closing menyusul, supaya terlihat posting mana yang menghasilkan pembeli.</p>
        </div>
      </section>
    </>
  );
}
