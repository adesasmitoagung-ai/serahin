import Link from "next/link";
import { CalendarDays } from "lucide-react";
import { CalendarTabs } from "@/components/calendar-tabs";
import { FORMAT_LABEL, STATUS_LABEL } from "@/components/content-card";
import type { WorkspaceCtx } from "@/lib/workspace/context";
import { planDay } from "@/app/t/[slug]/actions";

const fmtDate = (d: string) => new Date(d + "T00:00:00+07:00").toLocaleDateString("id-ID", { timeZone: "Asia/Jakarta", weekday: "long", day: "numeric", month: "long" });
const PLATFORM: Record<string, string> = { tiktok: "TikTok", instagram: "Instagram", youtube: "YouTube", facebook: "Facebook", linkedin: "LinkedIn" };
const HOT = new Set(["pending_approval", "pilih_angle", "butuh_izin"]);

export async function RencanaView({ ctx, searchParams }: { ctx: WorkspaceCtx; searchParams: { d?: string } }) {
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
      <CalendarTabs base={base} active="rencana" />
      <header>
        <h1 className="page-title">Rencana konten {date === today ? "hari ini" : fmtDate(date)}</h1>
        <p className="page-lead">Arif menyusun ide dari dokumen bisnis dan tren, Sekar menulis naskahnya, Tari memeriksa. Anda cukup menyetujui yang siap.</p>
      </header>
      <div className="card flex flex-wrap items-end gap-3">
        <form className="flex flex-wrap items-end gap-2">
          <label className="label">Pilih tanggal<input type="date" name="d" defaultValue={date} className="input" /></label>
          <button className="btn-ghost"><CalendarDays aria-hidden className="h-4 w-4" />Lihat rencana</button>
        </form>
        <form action={planDay.bind(null, slug)} className="flex items-end gap-2">
          <input type="hidden" name="date" value={date} />
          <button className="btn">Minta tim menyusun rencana {date === today ? "hari ini" : "tanggal ini"}</button>
        </form>
      </div>
      <section className="card">
        <h2 className="section-title">{list.length ? `${list.length} konten direncanakan` : "Belum ada rencana"}</h2>
        {list.length === 0 ? (
          <p className="mt-1 text-sm text-[var(--ink-3)]">Klik <b>Minta tim menyusun rencana</b> di atas, atau <Link href={`${base}/produksi/buat`} className="font-semibold text-[var(--brand)] underline">buat konten sendiri</Link>.</p>
        ) : (
          <ul className="mt-3 divide-y divide-[var(--brand-line)]">
            {list.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold leading-snug">{i.hook || "Ide sedang ditulis"}</p>
                  <p className="mt-0.5 text-xs text-[var(--ink-3)]">
                    {FORMAT_LABEL[i.format] ?? i.format} untuk {(i.platforms as string[]).map((p) => PLATFORM[p] ?? p).join(", ")}{i.pillar ? `, tema ${i.pillar.toLowerCase()}` : ""}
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
