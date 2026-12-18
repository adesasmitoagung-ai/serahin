"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/admin/auth";
import { testProviderKey } from "@/lib/admin/provider-test";
import { getSecret, loadPlatformConfig, PLATFORM_SETTINGS, PROVIDER_KEYS, type PlatformSetting, type ProviderKey } from "@/lib/secrets";

type State = { ok: boolean; msg?: string; at?: number };
const done = (ok: boolean, msg: string): State => ({ ok, msg, at: Date.now() });
const isKey = (n: string): n is ProviderKey => (PROVIDER_KEYS as readonly string[]).includes(n);
const isSetting = (n: string): n is PlatformSetting => (PLATFORM_SETTINGS as readonly string[]).includes(n);

/** Save a provider key into Vault. The value goes straight to the database; it is never logged or shown again. */
export async function saveProviderKey(name: string, _prev: State, fd: FormData): Promise<State> {
  const { supabase } = await requireAdmin();
  if (!isKey(name)) return done(false, "Key tidak dikenal.");
  const value = cleanKey(String(fd.get("value") ?? ""));
  if (!value) return done(false, "Tempel key-nya dulu.");
  const { error } = await supabase.rpc("admin_set_provider_key", { p_name: name, p_value: value });
  if (error) return done(false, error.message);
  await loadPlatformConfig(true);
  // Check right away so a typo shows up now, not when a tenant's job fails.
  const t = await testProviderKey(name, value);
  await supabase.rpc("admin_record_provider_test", { p_name: name, p_ok: t.ok, p_error: t.error });
  revalidatePath("/admin/integrasi");
  return t.ok ? done(true, `Tersimpan dan lolos tes.${t.note ? ` ${t.note}` : ""}`) : done(false, `Tersimpan, tapi tes gagal: ${t.error}`);
}

/**
 * Rapikan key yang ditempel: buang tanda kutip, awalan "Bearer"/"x-api-key:", spasi, dan baris baru.
 * Key provider tidak pernah berisi spasi, jadi tempelan dari dokumentasi atau email tetap tersimpan benar.
 */
function cleanKey(raw: string): string {
  return raw.trim().replace(/^["'`]+|["'`]+$/g, "").replace(/^(authorization:\s*)?(bearer\s+|x-api-key:\s*)/i, "").replace(/\s+/g, "");
}

export async function testProviderKeyNow(name: string): Promise<void> {
  const { supabase } = await requireAdmin();
  if (!isKey(name)) return;
  await loadPlatformConfig(true);
  const key = await getSecret(name);
  const t = key ? await testProviderKey(name, key) : { ok: false, error: "Belum diisi." };
  await supabase.rpc("admin_record_provider_test", { p_name: name, p_ok: t.ok, p_error: t.error });
  revalidatePath("/admin/integrasi");
}

export async function clearProviderKey(name: string): Promise<void> {
  const { supabase } = await requireAdmin();
  if (!isKey(name)) return;
  await supabase.rpc("admin_clear_provider_key", { p_name: name });
  await loadPlatformConfig(true);
  revalidatePath("/admin/integrasi");
}

const ROUTE = /^(apimart|sumopod|openrouter|gemini|qwen):[\w.\-/]{2,80}$/;

export async function savePlatformSetting(name: string, _prev: State, fd: FormData): Promise<State> {
  const { supabase } = await requireAdmin();
  if (!isSetting(name)) return done(false, "Pengaturan tidak dikenal.");
  let value = String(fd.get("value") ?? "").trim();
  // Workspace ID Qwen: tempelan URL endpoint (https://<ws>.ap-southeast-1.maas.aliyuncs.com/...) dirapikan jadi ID-nya saja.
  if (name === "QWEN_WORKSPACE_ID") value = value.replace(/^https?:\/\//i, "").split(/[./]/)[0].trim();
  if (value) {
    const routes = name === "AI_FALLBACK_ROUTES" ? value.split(",").map((s) => s.trim()).filter(Boolean) : [value];
    const bad = name.startsWith("AI_") ? routes.find((r) => !ROUTE.test(r)) : !/^[\w.\-/]{2,80}$/.test(value) ? value : undefined;
    if (bad) return done(false, `Format tidak valid: ${bad}. Contoh: apimart:gemini-3.8-flash`);
  }
  const { error } = await supabase.rpc("admin_set_platform_setting", { p_name: name, p_value: value });
  if (error) return done(false, error.message);
  await loadPlatformConfig(true);
  revalidatePath("/admin/model");
  revalidatePath("/admin/integrasi");
  return done(true, value ? "Tersimpan untuk semua tenant." : "Dikosongkan: kembali ke bawaan.");
}

function json(fd: FormData, k: string): Record<string, unknown> {
  const raw = String(fd.get(k) ?? "").trim() || "{}";
  const v = JSON.parse(raw);
  if (!v || typeof v !== "object" || Array.isArray(v)) throw new Error(`"${k}" harus objek JSON`);
  return v;
}

export async function saveTenantConfig(tenantId: string, _prev: State, fd: FormData): Promise<State> {
  const { supabase } = await requireAdmin();
  let ai, research, avatar, quotas;
  try {
    [ai, research, avatar, quotas] = ["ai", "research", "avatar", "quotas"].map((k) => json(fd, k));
  } catch (e) {
    return done(false, `JSON tidak valid: ${(e as Error).message}`);
  }
  const capRaw = String(fd.get("cap") ?? "").replace(/[^\d]/g, "");
  const { error } = await supabase.rpc("admin_set_tenant_config", {
    p_tenant: tenantId, p_ai: ai, p_research: research, p_avatar: avatar, p_quotas: quotas,
    p_cap_idr: capRaw ? Number(capRaw) : null, p_note: String(fd.get("note") ?? ""),
  });
  if (error) return done(false, error.message);
  revalidatePath(`/admin/tenant/${tenantId}`);
  return done(true, "Tersimpan.");
}

/** Which engine renders this tenant's AI videos. APIMart is the default; SnapGen costs more per clip. */
export async function saveTenantVideo(tenantId: string, _prev: State, fd: FormData): Promise<State> {
  const { supabase } = await requireAdmin();
  const provider = String(fd.get("provider") ?? "apimart");
  const resolution = String(fd.get("resolution") ?? "720p");
  const model = String(fd.get("model") ?? "").trim();
  const { error } = await supabase.rpc("admin_set_tenant_video", { p_tenant: tenantId, p_provider: provider, p_model: model || null, p_resolution: resolution });
  if (error) return done(false, error.message);
  revalidatePath(`/admin/tenant/${tenantId}`);
  return done(true, provider === "snapgen" ? "Tersimpan. Video berikutnya tenant ini dibuat lewat SnapGen." : "Tersimpan. Video tenant ini lewat APIMart.");
}

export async function createTenant(fd: FormData): Promise<void> {
  const { supabase } = await requireAdmin();
  const name = String(fd.get("name") ?? "").trim();
  const slug = String(fd.get("slug") ?? "").trim().toLowerCase();
  const prefix = String(fd.get("prefix") ?? "TK").trim().toUpperCase();
  const { error } = await supabase.rpc("create_tenant", { p_name: name, p_slug: slug, p_code_prefix: prefix });
  if (error) redirect(`/admin/tenant/baru?e=${encodeURIComponent(error.message)}`);
  redirect(`/t/${slug}/pengaturan`);
}

const SKILL_STAGES = ["aktif", "beta", "rencana", "mati"];

/** Skill Registry: ubah tahap satu skill (aktif, beta, rencana, mati) untuk semua tenant. */
export async function setSkillStage(key: string, fd: FormData): Promise<void> {
  const { supabase } = await requireAdmin();
  const stage = String(fd.get("stage") ?? "");
  if (!/^[a-z0-9][a-z0-9-]{1,40}$/.test(key) || !SKILL_STAGES.includes(stage)) return;
  const { error } = await supabase.rpc("admin_set_skill_stage", { p_key: key, p_stage: stage });
  if (error) throw new Error(error.message);
  revalidatePath("/admin/skill");
}
