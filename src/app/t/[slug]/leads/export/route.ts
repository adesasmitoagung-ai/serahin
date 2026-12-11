import { type NextRequest } from "next/server";
import { requireTenant } from "@/lib/tenant";

const esc = (v: unknown) => {
  const s = String(v ?? "");
  // Neutralise spreadsheet formula injection from public RSVP input.
  return `"${(/^[=+\-@]/.test(s) ? "'" + s : s).replace(/"/g, '""')}"`;
};
const SEG = new Set(["lead", "wa_list", "arc", "rsvp", "corporate", "media", "creator", "podcast", "community"]);

export async function GET(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const s = req.nextUrl.searchParams.get("s") ?? "lead";
  if (!SEG.has(s)) return new Response("bad segment", { status: 400 });
  const { supabase, tenant } = await requireTenant(slug);
  const { data } = await supabase.from("contacts")
    .select("name, phone, email, status, stage, score, stage_reason, wa_optin, source, queue_no, rating, quote, review_url, note, created_at")
    .eq("tenant_id", tenant.id).eq("segment", s).order("created_at");
  const head = ["name", "phone", "email", "status", "stage", "score", "stage_reason", "wa_optin", "source", "queue_no", "rating", "quote", "review_url", "note", "created_at"];
  const csv = [head, ...(data ?? []).map((r) => head.map((k) => (r as Record<string, unknown>)[k]))].map((r) => r.map(esc).join(",")).join("\n");
  return new Response("﻿" + csv, {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${slug}-${s}.csv"`, "cache-control": "no-store" },
  });
}
