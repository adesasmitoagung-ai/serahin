"use server";
import { after } from "next/server";
import { requireTenant } from "@/lib/tenant";
import { runWorker } from "@/lib/jobs/worker";
import { revalidateWorkspace } from "@/lib/workspace/revalidate";
import { LIBRARY_KINDS, LIBRARY_MAX_BYTES, LIBRARY_TYPES } from "@/lib/media/library";

/**
 * Perpustakaan aset: unggah dan hapus foto milik tenant. Semua lewat sesi pengguna (RLS storage + media_library),
 * file selalu di `tenant-files/<tenant_id>/library/...`, tidak pernah dari input klien.
 */
type State = { ok: boolean; msg?: string; at?: number };
const done = (ok: boolean, msg: string): State => ({ ok, msg, at: Date.now() });
const refresh = (slug: string) => { revalidateWorkspace(slug, "produksi/aset"); revalidateWorkspace(slug, "produksi/buat"); };

export async function uploadLibrary(slug: string, _prev: State, fd: FormData): Promise<State> {
  const { supabase, tenant, user } = await requireTenant(slug);
  const kind = String(fd.get("kind") ?? "foto");
  if (!LIBRARY_KINDS.some((k) => k.id === kind)) return done(false, "Jenis aset tidak dikenal.");
  const files = fd.getAll("file").filter((f): f is File => f instanceof File && f.size > 0);
  if (!files.length) return done(false, "Pilih minimal satu foto.");
  if (files.length > 10) return done(false, "Maksimal 10 foto sekali unggah.");
  const bad = files.find((f) => !LIBRARY_TYPES[f.type] || f.size > LIBRARY_MAX_BYTES);
  if (bad) return done(false, `${bad.name}: harus JPG, PNG, atau WebP dan maksimal 10 MB.`);
  const label = String(fd.get("title") ?? "").trim().slice(0, 100);

  let saved = 0;
  const errors: string[] = [];
  for (const [i, f] of files.entries()) {
    const path = `${tenant.id}/library/${crypto.randomUUID()}.${LIBRARY_TYPES[f.type]}`;
    const up = await supabase.storage.from("tenant-files").upload(path, f, { contentType: f.type, upsert: false });
    if (up.error) { errors.push(`${f.name}: ${up.error.message}`); continue; }
    const name = f.name.replace(/\.[a-z0-9]+$/i, "").replace(/[_-]+/g, " ").trim();
    const title = (label ? (files.length > 1 ? `${label} ${i + 1}` : label) : name || "Foto").slice(0, 120);
    const { error } = await supabase.from("media_library").insert({
      tenant_id: tenant.id, kind, title, storage_path: path, mime: f.type, bytes: f.size, created_by: user.id,
    });
    if (error) errors.push(`${f.name}: ${error.message}`);
    else saved++;
  }
  refresh(slug);
  if (!saved) return done(false, `Belum terunggah. ${errors[0] ?? ""}`.trim());
  return done(true, `${saved} foto tersimpan${errors.length ? `, ${errors.length} gagal (${errors[0]})` : ""}.`);
}

export async function renameLibrary(slug: string, id: string, fd: FormData) {
  const { supabase, tenant } = await requireTenant(slug);
  const title = String(fd.get("title") ?? "").trim().slice(0, 120);
  if (!title) return;
  const { error } = await supabase.from("media_library").update({ title }).eq("id", id).eq("tenant_id", tenant.id);
  if (error) throw new Error(error.message);
  refresh(slug);
}

/** Hanya pemilik/admin (RLS). Video yang sudah jadi tidak terpengaruh: file video disimpan terpisah. */
export async function deleteLibrary(slug: string, id: string) {
  const { supabase, tenant } = await requireTenant(slug);
  const { data: row } = await supabase.from("media_library").select("storage_path").eq("id", id).eq("tenant_id", tenant.id).maybeSingle();
  if (!row) return;
  const { data: gone, error } = await supabase.from("media_library").delete().eq("id", id).eq("tenant_id", tenant.id).select("id");
  if (error) throw new Error(error.message);
  if (!gone?.length) throw new Error("Hanya pemilik atau admin yang bisa menghapus aset.");
  await supabase.storage.from("tenant-files").remove([row.storage_path]);
  refresh(slug);
}

/** Gambar dari referensi: lewat RPC library_generate (gerbang fitur, kuota, foto wajib milik tenant ini). */
export async function generateFromReference(slug: string, _prev: State, fd: FormData): Promise<State> {
  const { supabase, tenant } = await requireTenant(slug);
  const refs = fd.getAll("ref").map(String).filter((x) => /^[0-9a-f-]{36}$/.test(x));
  if (!refs.length) return done(false, "Pilih 1 sampai 4 foto referensi.");
  if (refs.length > 4) return done(false, "Maksimal 4 foto referensi.");
  const { error } = await supabase.rpc("library_generate", {
    p_tenant: tenant.id,
    p_refs: refs,
    p_prompt: String(fd.get("prompt") ?? "").trim().slice(0, 1000),
    p_aspect: String(fd.get("aspect") ?? "4:5"),
    p_kind: String(fd.get("kind") ?? "foto"),
    p_count: Number(fd.get("count") ?? 1),
  });
  if (error) return done(false, error.message);
  after(async () => { try { await runWorker(2, 120_000); } catch (e) { console.error("worker", e); } });
  refresh(slug);
  return done(true, "Dimas sedang membuat gambarnya. Hasil masuk ke daftar di bawah dalam 1–3 menit.");
}
