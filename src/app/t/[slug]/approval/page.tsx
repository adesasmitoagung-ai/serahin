import { requireTenant } from "@/lib/tenant";
import { approveAllPassing, approveOne, rejectOne } from "../actions";
import type { TScript, TQcVerdict } from "@/lib/agents/contracts";

export default async function Approval({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { supabase, tenant, role } = await requireTenant(slug);
  const canDecide = ["owner", "admin", "approver"].includes(role);
  const { data: items } = await supabase.from("content_items").select("id, plan_date, format, platforms, pillar, hook, script, qc, revision")
    .eq("tenant_id", tenant.id).eq("status", "pending_approval").order("plan_date").order("created_at");
  const passing = (items ?? []).filter((i) => (i.qc as TQcVerdict | null)?.pass).length;
  return (
    <>
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Approval ({items?.length ?? 0})</h1>
        {canDecide && passing > 0 && (
          <form action={approveAllPassing.bind(null, slug)}><button className="btn">Approve {passing} yang lolos QC</button></form>
        )}
      </div>
      {!canDecide && <p className="text-sm text-neutral-500">Peran Anda tidak bisa approve. Minta owner/approver.</p>}
      <div className="space-y-4">
        {(items ?? []).map((i) => {
          const s = i.script as TScript;
          const qc = i.qc as TQcVerdict | null;
          return (
            <article key={i.id} className="card space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="badge">{String(i.plan_date)}</span><span className="badge">{i.format}</span>
                <span className="badge">{(i.platforms as string[]).join(", ")}</span><span className="badge">{i.pillar}</span>
                <span className={`badge ${qc?.pass ? "bg-green-100 text-green-800" : "bg-amber-100 text-amber-800"}`}>QC {qc?.pass ? "lolos" : "perlu cek"}</span>
                {i.revision > 0 && <span className="badge">rev {i.revision}</span>}
              </div>
              <h3 className="font-semibold">{s?.hook}</h3>
              <p className="whitespace-pre-wrap text-sm">{s?.spoken_script}</p>
              {s?.slides?.length > 0 && <ol className="list-decimal pl-5 text-sm">{s.slides.map((x, k) => <li key={k}>{x}</li>)}</ol>}
              <details className="text-sm">
                <summary className="cursor-pointer text-neutral-600">Caption, visual & QC</summary>
                <div className="mt-2 space-y-1 text-neutral-700">
                  <p><b>Visual:</b> {s?.visual_brief}</p>
                  <p><b>TikTok:</b> {s?.captions?.tiktok}</p>
                  <p><b>Instagram:</b> {s?.captions?.instagram}</p>
                  <p><b>YouTube:</b> {s?.captions?.youtube_title}</p>
                  <p><b>Kutipan:</b> {(s?.quotes_used ?? []).join(" | ") || "-"}</p>
                  {qc?.issues?.map((x, k) => <p key={k} className={x.severity === "block" ? "text-red-700" : "text-amber-700"}>• [{x.rule}] {x.detail}</p>)}
                </div>
              </details>
              {canDecide && (
                <div className="flex flex-wrap items-end gap-2">
                  <form action={approveOne.bind(null, slug, i.id)}><button className="btn">Approve</button></form>
                  <form action={rejectOne.bind(null, slug, i.id)} className="flex flex-1 items-end gap-2">
                    <input name="note" placeholder="Catatan revisi (kosong = tolak permanen)" className="input" />
                    <button className="btn-danger">Revisi / tolak</button>
                  </form>
                </div>
              )}
            </article>
          );
        })}
        {!items?.length && <p className="text-sm text-neutral-500">Tidak ada yang menunggu approval.</p>}
      </div>
    </>
  );
}
