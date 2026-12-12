import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export type MediaRow = {
  id: string; content_item_id: string; kind: string; provider: string; status: string;
  url: string | null; storage_path: string | null; expires_at: string | null; position: number;
  meta: Record<string, unknown> | null;
};
export type Media = MediaRow & { view: string | null; download: string | null; expired: boolean };

export const MEDIA_COLS = "id, content_item_id, kind, provider, status, url, storage_path, expires_at, position, meta";

/** Signed URLs for stored files (one batch call), provider URLs while still valid. RLS limits paths to the tenant. */
export async function resolveMedia(supabase: SupabaseClient, rows: MediaRow[]): Promise<Media[]> {
  const live = rows.filter((r) => !(r.meta as { superseded?: boolean } | null)?.superseded);
  const paths = live.map((r) => r.storage_path).filter((p): p is string => !!p);
  const signed = new Map<string, string>();
  if (paths.length) {
    const { data } = await supabase.storage.from("tenant-files").createSignedUrls(paths, 60 * 60 * 6);
    for (const d of data ?? []) if (d.path && d.signedUrl) signed.set(d.path, d.signedUrl);
  }
  const now = Date.now();
  return live.map((r) => {
    const s = r.storage_path ? signed.get(r.storage_path) ?? null : null;
    const expired = !s && !!r.expires_at && Date.parse(r.expires_at) < now;
    const view = s ?? (expired ? null : r.url);
    const name = `${r.kind}-${r.position + 1}`;
    const download = s ? `${s}&download=${encodeURIComponent(name)}` : view;
    return { ...r, view, download, expired };
  });
}

export function byItem(media: Media[]) {
  const m = new Map<string, Media[]>();
  for (const a of media) m.set(a.content_item_id, [...(m.get(a.content_item_id) ?? []), a]);
  for (const list of m.values()) list.sort((a, b) => a.position - b.position);
  return m;
}
