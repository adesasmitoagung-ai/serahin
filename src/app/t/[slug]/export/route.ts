import { type NextRequest } from "next/server";
import { requireTenant } from "@/lib/tenant";

const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;

/**
 * Generic CSV for bulk-upload in third-party schedulers (columns map to most tools).
 * `ai_label` = "yes" for every AI-made item: turn on the platform's AI-content toggle when uploading.
 */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { supabase, tenant } = await requireTenant(slug);
  const { data } = await supabase.from("publications")
    .select("id, platform, scheduled_at, caption, attribution_code, content_items(format, ai_generated, assets(url, status))")
    .eq("tenant_id", tenant.id).in("status", ["draft", "exported"]).order("scheduled_at");
  const rows = (data ?? []).map((p) => {
    const ci = p.content_items as unknown as { format: string; ai_generated: boolean; assets: { url: string; status: string }[] };
    const media = ci?.assets?.find((a) => a.status === "ready")?.url ?? "";
    const local = p.scheduled_at ? new Date(p.scheduled_at).toLocaleString("sv-SE", { timeZone: "Asia/Jakarta" }) : "";
    return [local.slice(0, 10), local.slice(11, 16), p.platform, ci?.format, p.caption, media, ci?.ai_generated ? "yes" : "no", p.attribution_code];
  });
  await supabase.from("publications").update({ status: "exported" }).eq("tenant_id", tenant.id).eq("status", "draft");
  const csv = [["date", "time", "platform", "format", "caption", "media_url", "ai_label", "code"], ...rows].map((r) => r.map(esc).join(",")).join("\n");
  return new Response("﻿" + csv, {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${slug}-jadwal.csv"` },
  });
}
