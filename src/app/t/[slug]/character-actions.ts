"use server";
import { after } from "next/server";
import { runWorker } from "@/lib/jobs/worker";
import { requireTenant } from "@/lib/tenant";
import { revalidateWorkspace } from "@/lib/workspace/revalidate";
import { isVoice } from "@/lib/media/tts";

/**
 * Karakter & narator Studio (tabel studio_characters, sudah ada sejak migrasi 021).
 * RLS: hanya pemilik/admin tenant yang menambah, mengubah, dan menghapus; anggota lain hanya melihat.
 */
type State = { ok: boolean; msg?: string; at?: number };
const done = (ok: boolean, msg: string): State => ({ ok, msg, at: Date.now() });
const refresh = (slug: string) => { revalidateWorkspace(slug, "produksi/karakter"); revalidateWorkspace(slug, "produksi/buat"); };

function fields(fd: FormData) {
  const name = String(fd.get("name") ?? "").trim().slice(0, 80);
  const description = String(fd.get("description") ?? "").trim().slice(0, 2000);
  const v = String(fd.get("voice") ?? "");
  return { name, description, voice: isVoice(v) ? v : null };
}

export async function saveCharacter(slug: string, id: string | null, _prev: State, fd: FormData): Promise<State> {
  const { supabase, tenant, user, role } = await requireTenant(slug);
  if (!["owner", "admin"].includes(role)) return done(false, "Hanya pemilik atau admin yang bisa mengubah karakter.");
  const f = fields(fd);
  if (!f.name) return done(false, "Nama karakter wajib diisi.");
  const { error } = id
    ? await supabase.from("studio_characters").update(f).eq("tenant_id", tenant.id).eq("id", id)
    : await supabase.from("studio_characters").insert({ ...f, tenant_id: tenant.id, created_by: user.id });
  if (error) return done(false, error.message);
  refresh(slug);
  return done(true, id ? "Karakter diperbarui." : `${f.name} siap dipakai di Racik Video.`);
}

export async function toggleCharacter(slug: string, id: string, active: boolean) {
  const { supabase, tenant } = await requireTenant(slug);
  const { error } = await supabase.from("studio_characters").update({ active }).eq("tenant_id", tenant.id).eq("id", id);
  if (error) throw new Error(error.message);
  refresh(slug);
}

export async function deleteCharacter(slug: string, id: string) {
  const { supabase, tenant } = await requireTenant(slug);
  // Video lama tetap ada: content_items.character_id otomatis dikosongkan (on delete set null).
  const { error } = await supabase.from("studio_characters").delete().eq("tenant_id", tenant.id).eq("id", id);
  if (error) throw new Error(error.message);
  refresh(slug);
}

const UUID = /^[0-9a-f-]{36}$/;

/** Model AI: minta 1–4 kandidat wajah lewat RPC model_generate (gerbang fitur, kuota, aset wajib milik tenant ini). */
export async function generateModel(slug: string, characterId: string | null, _prev: State, fd: FormData): Promise<State> {
  const { supabase, tenant } = await requireTenant(slug);
  const refs = fd.getAll("ref").map(String).filter((x) => UUID.test(x)).slice(0, 4);
  const angle = String(fd.get("angle") ?? "").trim();
  const prompt = [String(fd.get("prompt") ?? "").trim(), angle].filter(Boolean).join(". ").slice(0, 1000);
  const { error } = await supabase.rpc("model_generate", {
    p_tenant: tenant.id,
    p_prompt: prompt,
    p_refs: refs,
    p_count: Number(fd.get("count") ?? 4),
    p_character: characterId && UUID.test(characterId) ? characterId : null,
  });
  if (error) return done(false, error.message);
  after(async () => { try { await runWorker(2, 120_000); } catch (e) { console.error("worker", e); } });
  refresh(slug);
  revalidateWorkspace(slug, "produksi/aset");
  return done(true, "Dimas sedang membuat kandidat wajah. Hasilnya muncul di Kandidat wajah dalam 1–3 menit.");
}

/** Pasang (atau lepas) wajah karakter dari Perpustakaan aset; trigger DB menolak foto tenant lain. */
export async function setCharacterFace(slug: string, fd: FormData) {
  const { supabase, tenant } = await requireTenant(slug);
  const id = String(fd.get("character") ?? "");
  const photo = String(fd.get("photo") ?? "");
  if (!UUID.test(id)) return;
  const { error } = await supabase.from("studio_characters").update({ photo_id: UUID.test(photo) ? photo : null })
    .eq("tenant_id", tenant.id).eq("id", id);
  if (error) throw new Error(error.message);
  refresh(slug);
}
