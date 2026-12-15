"use server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin/auth";
import { FEATURES, STAGES, STUDIO_MODES, STUDIO_TOOLS } from "@/lib/workspace/features";
import { BUSINESS_LABEL, isBusinessKind } from "@/lib/workspace/vocab";

type State = { ok: boolean; msg?: string; at?: number };
const done = (ok: boolean, msg: string): State => ({ ok, msg, at: Date.now() });
/** Hanya kunci dari katalog di kode; fitur terkunci (Beranda, Info bisnis, Pengaturan) tidak bisa diatur. */
const KEYS = new Set([...FEATURES.filter((f) => !f.locked).map((f) => f.key), ...STUDIO_MODES.map((m) => m.key), ...STUDIO_TOOLS.map((m) => m.key)]);

/** Hanya baris yang berubah (nilai baru beda dari `prev:<key>`) yang dikirim. */
function changes(fd: FormData, prefix: string): [string, string][] {
  const out: [string, string][] = [];
  for (const [name, v] of fd.entries()) {
    if (!name.startsWith(prefix)) continue;
    const key = name.slice(prefix.length);
    if (!KEYS.has(key)) continue;
    if (String(v) !== String(fd.get(`prev:${key}`) ?? "")) out.push([key, String(v)]);
  }
  return out;
}

/** Tahap global: berlaku untuk semua tenant. "bawaan" = kembali ke tahap di kode. */
export async function saveFeatureStages(_prev: State, fd: FormData): Promise<State> {
  const { supabase } = await requireAdmin();
  const list = changes(fd, "stage:");
  if (!list.length) return done(true, "Tidak ada yang berubah.");
  for (const [key, stage] of list) {
    if (stage !== "bawaan" && !(STAGES as string[]).includes(stage)) return done(false, `Tahap tidak dikenal untuk ${key}.`);
    const { error } = await supabase.rpc("admin_set_feature_stage", { p_key: key, p_stage: stage });
    if (error) return done(false, error.message);
  }
  revalidatePath("/admin/fitur");
  revalidatePath("/t/[slug]", "layout");
  return done(true, `${list.length} fitur diperbarui untuk semua tenant.`);
}

/** Pengecualian satu tenant: "" = ikut pengaturan global, "on" = nyalakan, "off" = matikan. */
export async function saveTenantFeatures(tenantId: string, _prev: State, fd: FormData): Promise<State> {
  const { supabase } = await requireAdmin();
  const list = changes(fd, "t:");
  if (!list.length) return done(true, "Tidak ada yang berubah.");
  for (const [key, v] of list) {
    const enabled = v === "on" ? true : v === "off" ? false : null;
    const { error } = await supabase.rpc("admin_set_tenant_feature", { p_tenant: tenantId, p_key: key, p_enabled: enabled });
    if (error) return done(false, error.message);
  }
  revalidatePath(`/admin/tenant/${tenantId}`);
  revalidatePath("/admin/fitur");
  revalidatePath("/t/[slug]", "layout");
  return done(true, `${list.length} pengaturan fitur tenant ini diperbarui.`);
}

/** Jenis bisnis satu tenant (kosakata dashboard). Butuh migrasi 000029. */
export async function saveTenantBusiness(tenantId: string, _prev: State, fd: FormData): Promise<State> {
  const { supabase } = await requireAdmin();
  const kind = fd.get("business");
  if (!isBusinessKind(kind)) return done(false, "Jenis bisnis tidak dikenal.");
  const { error } = await supabase.rpc("admin_set_tenant_business", { p_tenant: tenantId, p_kind: kind });
  if (error) return done(false, error.message);
  revalidatePath(`/admin/tenant/${tenantId}`);
  revalidatePath("/t/[slug]", "layout");
  return done(true, `Jenis bisnis: ${BUSINESS_LABEL[kind]}.`);
}
