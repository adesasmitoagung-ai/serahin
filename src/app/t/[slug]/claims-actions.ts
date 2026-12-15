"use server";
import { redirect } from "next/navigation";
import { requireTenant } from "@/lib/tenant";
import { revalidateWorkspace, workspaceBase } from "@/lib/workspace/revalidate";
import { CATEGORIES, RULE_TYPES, TEMPLATES, type Category, type RuleType } from "@/lib/claims/templates";

/**
 * Claim Library milik tenant. Hanya owner/admin yang mengubah (dicek di sini dan oleh RLS claim_rules).
 * tenant_id selalu dari slug yang lolos RLS, tidak pernah dari form.
 */
type State = { ok: boolean; msg?: string; at?: number };
const done = (ok: boolean, msg: string): State => ({ ok, msg, at: Date.now() });
const isRuleType = (v: string): v is RuleType => RULE_TYPES.some((r) => r.id === v);
const isCategory = (v: string): v is Category => CATEGORIES.some((c) => c.id === v);
const norm = (s: string) => s.trim().replace(/\s+/g, " ");

async function editor(slug: string) {
  const ctx = await requireTenant(slug);
  if (!["owner", "admin"].includes(ctx.role)) throw new Error("Hanya pemilik atau admin yang bisa mengubah aturan klaim.");
  return ctx;
}

function refresh(slug: string) {
  revalidateWorkspace(slug, "aturan");
  revalidateWorkspace(slug); // peringatan aturan kosong di Kantor tim
}

export async function addClaimRule(slug: string, _prev: State, fd: FormData): Promise<State> {
  const { supabase, tenant, user, role } = await requireTenant(slug);
  if (!["owner", "admin"].includes(role)) return done(false, "Hanya pemilik atau admin yang bisa mengubah aturan.");
  const type = String(fd.get("rule_type") ?? "");
  const value = norm(String(fd.get("value") ?? "")).slice(0, 500);
  const detail = norm(String(fd.get("detail") ?? "")).slice(0, 500) || null;
  if (!isRuleType(type)) return done(false, "Jenis aturan tidak dikenal.");
  if (!value) return done(false, "Isi aturannya dulu.");
  if (type === "pronunciation" && !detail) return done(false, "Tulis cara mengucapkannya.");
  const { error } = await supabase.from("claim_rules")
    .insert({ tenant_id: tenant.id, rule_type: type, value, detail, created_by: user.id });
  if (error) return done(false, error.code === "23505" ? "Aturan ini sudah ada." : "Aturan belum tersimpan. Coba lagi.");
  refresh(slug);
  return done(true, "Tersimpan");
}

export async function toggleClaimRule(slug: string, id: string, active: boolean) {
  const { supabase, tenant } = await editor(slug);
  await supabase.from("claim_rules").update({ active }).eq("id", id).eq("tenant_id", tenant.id);
  refresh(slug);
}

export async function deleteClaimRule(slug: string, id: string) {
  const { supabase, tenant } = await editor(slug);
  await supabase.from("claim_rules").delete().eq("id", id).eq("tenant_id", tenant.id);
  refresh(slug);
}

export async function saveClaimSettings(slug: string, _prev: State, fd: FormData): Promise<State> {
  const { supabase, tenant, role } = await requireTenant(slug);
  if (!["owner", "admin"].includes(role)) return done(false, "Hanya pemilik atau admin yang bisa mengubah aturan.");
  const category = String(fd.get("product_category") ?? "umum");
  if (!isCategory(category)) return done(false, "Kategori tidak dikenal.");
  const { error } = await supabase.from("tenant_config")
    .update({ product_category: category, claims_whitelist_only: fd.get("claims_whitelist_only") === "on" })
    .eq("tenant_id", tenant.id);
  if (error) return done(false, "Pengaturan belum tersimpan. Coba lagi.");
  refresh(slug);
  return done(true, "Tersimpan");
}

/** Tambahkan contoh aturan untuk satu kategori; aturan yang sudah ada dilewati, tidak ada yang ditimpa. */
export async function applyClaimTemplate(slug: string, fd: FormData) {
  const { supabase, tenant, user } = await editor(slug);
  const category = String(fd.get("category") ?? "");
  const back = `${workspaceBase(fd, slug)}/aturan`;
  if (!isCategory(category)) redirect(`${back}?e=${encodeURIComponent("Kategori tidak dikenal.")}`);
  const { data: existing } = await supabase.from("claim_rules").select("rule_type, value").eq("tenant_id", tenant.id);
  const have = new Set((existing ?? []).map((r) => `${r.rule_type}:${norm(r.value).toLowerCase()}`));
  const rows = TEMPLATES[category]
    .filter((t) => !have.has(`${t.rule_type}:${norm(t.value).toLowerCase()}`))
    .map((t) => ({ tenant_id: tenant.id, rule_type: t.rule_type, value: t.value, detail: t.detail ?? null, created_by: user.id }));
  const { error } = rows.length ? await supabase.from("claim_rules").insert(rows) : { error: null };
  refresh(slug);
  redirect(`${back}?${error ? `e=${encodeURIComponent("Contoh belum tersimpan. Coba lagi.")}` : `ok=${rows.length}`}`);
}
