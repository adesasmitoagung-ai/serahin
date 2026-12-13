// media-persist: copies provider-hosted media (APIMart links expire after ~24 h)
// into the private bucket tenant-files and fills assets.storage_path.
// Runs inside Supabase, so it uses the function's built-in secret key and needs
// no SUPABASE_SECRET_KEY in Vercel. Called by pg_cron (media-persist-sweep) with
// the Vault cron_secret; it never returns or logs any key.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import postgres from "npm:postgres@3.4.5";
import { createClient } from "npm:@supabase/supabase-js@2";

const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 2, idle_timeout: 20 });

function serviceKey(): string {
  const raw = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (raw) {
    try {
      const k = JSON.parse(raw)?.default;
      if (typeof k === "string" && k) return k;
    } catch { /* fall back */ }
  }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
}
const storage = createClient(Deno.env.get("SUPABASE_URL")!, serviceKey(), {
  auth: { persistSession: false, autoRefreshToken: false },
}).storage.from("tenant-files");

const UUID = /^[0-9a-f-]{36}$/;
const MAX_ATTEMPTS = 5;

type Row = { id: string; tenant_id: string; content_item_id: string | null; kind: string; position: number; url: string };

function extFor(type: string) {
  return type.includes("png") ? "png"
    : type.includes("jpeg") || type.includes("jpg") ? "jpg"
    : type.includes("webp") ? "webp"
    : type.includes("mp4") ? "mp4" : "bin";
}

// Same names the app's media_poll / video_poll use, so a later app-side store overwrites the same object.
function nameFor(a: Row) {
  const raw = a.kind.includes("video") ? `video-${a.id}` : `${a.content_item_id}-${a.position}-${a.id.slice(0, 8)}`;
  return raw.replace(/[^a-zA-Z0-9_-]/g, "");
}

async function persist(a: Row): Promise<{ id: string; ok: boolean; error?: string }> {
  try {
    if (!UUID.test(a.tenant_id)) throw new Error("tenant id tidak valid");
    const src = await fetch(a.url, { signal: AbortSignal.timeout(120_000) });
    if (!src.ok) throw new Error(`Unduh hasil ${src.status}`);
    const type = src.headers.get("content-type") ?? "application/octet-stream";
    const path = `${a.tenant_id}/media/${nameFor(a)}.${extFor(type)}`;
    const body = new Uint8Array(await src.arrayBuffer());
    const { error } = await storage.upload(path, body, { contentType: type, upsert: true });
    if (error) throw new Error(`Simpan file: ${error.message}`);
    await sql`update public.assets
              set storage_path = ${path}, expires_at = null, meta = (coalesce(meta, '{}'::jsonb) - 'store_error') || ${sql.json({ stored_by: "media-persist" })}
              where id = ${a.id} and storage_path is null`;
    return { id: a.id, ok: true };
  } catch (e) {
    const msg = String((e as Error)?.message ?? e).slice(0, 200);
    await sql`update public.assets
              set meta = coalesce(meta, '{}'::jsonb) || ${sql.json({ store_error: msg })}
                         || jsonb_build_object('store_attempts', coalesce((meta->>'store_attempts')::int, 0) + 1)
              where id = ${a.id}`.catch(() => {});
    return { id: a.id, ok: false, error: msg };
  }
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("method", { status: 405 });
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const [{ ok }] = await sql`select coalesce(app.verify_cron_token(${token}), false) as ok`;
  if (!ok) return new Response("unauthorized", { status: 401 });

  const body = await req.json().catch(() => ({})) as { asset_id?: string; content_item_id?: string; limit?: number };
  const limit = Math.min(Math.max(Number(body.limit) || 8, 1), 20);
  const assetId = body.asset_id && UUID.test(body.asset_id) ? body.asset_id : null;
  const itemId = body.content_item_id && UUID.test(body.content_item_id) ? body.content_item_id : null;

  const rows = await sql<Row[]>`
    select id, tenant_id, content_item_id, kind, position, url from public.assets
    where provider = 'apimart' and status = 'ready' and storage_path is null and url is not null
      and (expires_at is null or expires_at > now())
      and coalesce((meta->>'store_attempts')::int, 0) < ${MAX_ATTEMPTS}
      and coalesce((meta->>'superseded')::boolean, false) = false
      and (${assetId}::uuid is null or id = ${assetId}::uuid)
      and (${itemId}::uuid is null or content_item_id = ${itemId}::uuid)
    order by expires_at nulls last, created_at
    limit ${limit}`;

  const results: Awaited<ReturnType<typeof persist>>[] = [];
  for (let i = 0; i < rows.length; i += 4) results.push(...await Promise.all(rows.slice(i, i + 4).map(persist)));
  const stored = results.filter((r) => r.ok).length;
  return Response.json({ picked: rows.length, stored, failed: results.filter((r) => !r.ok) });
});
