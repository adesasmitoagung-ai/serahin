import Link from "next/link";
import { CalendarDays } from "lucide-react";
import { FORMAT_LABEL, STATUS_LABEL } from "@/components/content-card";
import type { WorkspaceCtx } from "@/lib/workspace/context";
import { planDay } from "@/app/t/[slug]/actions";
import { platformLabel } from "@/lib/channels/platforms";

const fmtDate = (d: string) => new Date(d + "T00:00:00+07:00").toLocaleDateString("id-ID", { timeZone: "Asia/Jakarta", weekday: "long", day: "numeric", month: "long" });
const HOT = new Set(["pending_approval", "pilih_angle", "butuh_izin"]);

export async function RencanaView({ ctx, searchParams }: { ctx: WorkspaceCtx; searchParams: { d?: string; w?: string } }) {
  const { slug, base } = ctx;
  const sp = searchParams;
  const { supabase, tenant } = ctx;
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
  const date = sp.d ?? today;
  const { data: items } = await supabase.from("content_items").select("id, format, platforms, pillar, hook, status, revision")
    .eq("tenant_id", tenant.id).eq("plan_date", date).order("created_at");
  const list = items ?? [];
  return (
    <>
      <header id="rencana" className="scroll-mt-6">
        <h2 className="section-title">Rencana harian {date === today ? "hari ini" : fmtDate(date)}</h2>
        <p className="mt-1 text-sm text-[var(--ink-2)]">Arif menyusun ide dari dokumen bisnis dan tren, Sekar menulis naskahnya, Tari memeriksa. Anda cukup menyetujui yang siap.</p>
      </header>
      <div className="card flex flex-wrap items-end gap-3">
        <form className="flex flex-wrap items-end gap-2">
          <label className="label">Pilih tanggal<input type="date" name="d" defaultValue={date} className="input" /></label>{sp.w && <input type="hidden" name="w" value={sp.w} />}
          <button className="btn-ghost"><CalendarDays aria-hidden className="h-4 w-4" />Lihat rencana</button>
        </form>
        <form action={planDay.bind(null, slug)} className="flex items-end gap-2">
          <input type="hidden" name="date" value={date} />
          <button className="btn">Minta tim menyusun rencana {date === today ? "hari ini" : "tanggal ini"}</button>
        </form>
      </div>
      <section className="card">
        <h3 className="h2">{list.length ? `${list.length} konten direncanakan` : "Belum ada rencana"}</h3>
        {list.length === 0 ? (
          <p className="mt-1 text-sm text-[var(--ink-3)]">Klik <b>Minta tim menyusun rencana</b> di atas, atau <Link href={`${base}/produksi/buat`} className="font-semibold text-[var(--brand)] underline">buat konten sendiri</Link>.</p>
        ) : (
          <ul className="mt-3 divide-y divide-[var(--brand-line)]">
            {list.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold leading-snug">{i.hook || "Ide sedang ditulis"}</p>
                  <p className="mt-0.5 text-xs text-[var(--ink-3)]">
                    {FORMAT_LABEL[i.format] ?? i.format} untuk {(i.platforms as string[]).map(platformLabel).join(", ")}{i.pillar ? `, tema ${i.pillar.toLowerCase()}` : ""}
                  </p>
                </div>
                <span className={HOT.has(i.status) ? "badge !bg-amber-100 !text-amber-900" : "chip"}>
                  {STATUS_LABEL[i.status] ?? i.status}{i.revision ? ` (revisi ke-${i.revision})` : ""}
                </span>
                {i.status === "pending_approval" && <Link href={`${base}/approval`} className="btn shrink-0">Tinjau</Link>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
