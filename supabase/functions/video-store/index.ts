// Copies one finished AI video into tenant storage: tenant-files/<tenant_id>/video/<asset_id>.mp4
// Called by the serahin worker with a single-use ticket issued in Postgres
// (app.issue_video_store_ticket). The ticket decides the asset, tenant and source URL,
// so the caller cannot choose where a file goes. Deploy with verify_jwt = false.
import { createClient } from "npm:@supabase/supabase-js@2";

const MAX_BYTES = 200 * 1024 * 1024;
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "method not allowed" }, 405);
  const { ticket } = await req.json().catch(() => ({}));
  if (typeof ticket !== "string" || !/^[0-9a-f-]{36}$/i.test(ticket)) return json({ error: "bad ticket" }, 400);

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
  const { data, error } = await sb.rpc("redeem_video_store_ticket", { p_token: ticket });
  const t = Array.isArray(data) ? data[0] : null;
  if (error || !t) return json({ error: "invalid or expired ticket" }, 403);

  const src = new URL(t.source_url);
  if (src.protocol !== "https:") return json({ error: "source must be https" }, 400);
  const upstream = await fetch(src, { redirect: "follow", signal: AbortSignal.timeout(90_000) });
  if (!upstream.ok) return json({ error: `source ${upstream.status}` }, 502);
  const declared = Number(upstream.headers.get("content-length") ?? 0);
  if (declared > MAX_BYTES) return json({ error: "file too large" }, 413);
  const bytes = new Uint8Array(await upstream.arrayBuffer());
  if (bytes.length === 0 || bytes.length > MAX_BYTES) return json({ error: "bad file size" }, 413);

  const path = `${t.tenant_id}/video/${t.asset_id}.mp4`;
  const up = await sb.storage.from("tenant-files").upload(path, bytes, { contentType: "video/mp4", upsert: true });
  if (up.error) return json({ error: `upload: ${up.error.message}` }, 500);
  return json({ path, bytes: bytes.length });
});
