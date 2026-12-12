import "server-only";
import { env } from "@/lib/env";

/**
 * Asks the `video-store` edge function to copy one finished video into tenant storage.
 * The ticket is single-use, tied to one asset, and was issued by Postgres
 * (app.issue_video_store_ticket); no service key lives in the app.
 */
export async function storeVideo(ticket: string): Promise<{ path: string; bytes: number }> {
  if (!/^[0-9a-f-]{36}$/i.test(ticket)) throw new Error("Tiket simpan video tidak valid.");
  const res = await fetch(`${env.supabaseUrl()}/functions/v1/video-store`, {
    method: "POST",
    headers: { "content-type": "application/json", apikey: env.supabaseAnonKey() },
    body: JSON.stringify({ ticket }),
    signal: AbortSignal.timeout(110_000),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body?.path) throw new Error(`video-store ${res.status}: ${JSON.stringify(body).slice(0, 200)}`);
  return { path: String(body.path), bytes: Number(body.bytes ?? 0) };
}
