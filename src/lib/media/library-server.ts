import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { LibraryItem } from "./library";

/** Daftar aset tenant + URL bertanda tangan (satu panggilan). RLS membatasi ke tenant sendiri. */
export async function listLibrary(supabase: SupabaseClient, tenantId: string, limit = 200): Promise<LibraryItem[]> {
  const { data } = await supabase.from("media_library").select("id, kind, title, source, storage_path, created_at")
    .eq("tenant_id", tenantId).order("created_at", { ascending: false }).limit(limit);
  const rows = data ?? [];
  const signed = new Map<string, string>();
  if (rows.length) {
    const { data: urls } = await supabase.storage.from("tenant-files").createSignedUrls(rows.map((r) => r.storage_path), 60 * 60 * 6);
    for (const u of urls ?? []) if (u.path && u.signedUrl) signed.set(u.path, u.signedUrl);
  }
  return rows.map((r) => ({ ...r, view: signed.get(r.storage_path) ?? null }));
}
