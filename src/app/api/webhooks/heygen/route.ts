import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { withTenant } from "@/lib/db/agent";
import { enqueue } from "@/lib/jobs/queue";

/**
 * HeyGen completion webhook. The payload is not trusted: we only use it to
 * schedule an immediate status poll, which re-reads the result from HeyGen's API.
 * callback_id = "<tenant_id>:<asset_id>"; the asset must belong to that tenant.
 */
export async function POST(req: NextRequest) {
  if (req.nextUrl.searchParams.get("token") !== env.heygenWebhookToken()) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const body = await req.json().catch(() => ({}));
  const callbackId: string = body?.event_data?.callback_id ?? body?.callback_id ?? "";
  const [tenantId, assetId] = callbackId.split(":");
  const uuid = /^[0-9a-f-]{36}$/i;
  if (!uuid.test(tenantId ?? "") || !uuid.test(assetId ?? "")) return NextResponse.json({ ok: true });
  await withTenant(tenantId, async (tx) => {
    const [asset] = await tx`select id from public.assets where id = ${assetId} and status = 'rendering'`;
    if (asset) await enqueue(tx, "video_poll", { asset_id: assetId, n: 0 }, 0);
  });
  return NextResponse.json({ ok: true });
}
