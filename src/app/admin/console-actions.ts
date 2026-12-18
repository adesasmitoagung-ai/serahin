"use server";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin/auth";
import { employee } from "@/lib/workforce/catalog";

type State = { ok: boolean; msg?: string; at?: number };
const done = (ok: boolean, msg: string): State => ({ ok, msg, at: Date.now() });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ROUTE = /^(apimart|sumopod|openrouter|gemini|qwen):[\w.\-/]{2,80}$/;
const IMAGE: Record<string, "png" | "jpg" | "webp"> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

/** Owner writes what to change; optional screenshot goes to the private platform-requests bucket. */
export async function createChangeRequest(_prev: State, fd: FormData): Promise<State> {
  const { supabase, userId } = await requireAdmin();
  const title = String(fd.get("title") ?? "").trim();
  const body = String(fd.get("body") ?? "").trim();
  const area = String(fd.get("area") ?? "").trim().slice(0, 80) || "Umum";
  const kind = String(fd.get("kind") ?? "fitur");
  const priority = String(fd.get("priority") ?? "normal");
  const pageUrl = String(fd.get("page_url") ?? "").trim().slice(0, 300) || null;
  if (title.length < 3) return done(false, "Tulis judul singkat dulu, minimal 3 huruf.");
  if (!["tata_letak", "fitur", "perbaikan", "lainnya"].includes(kind) || !["rendah", "normal", "tinggi"].includes(priority))
    return done(false, "Pilihan jenis atau prioritas tidak dikenal.");

  let screenshot: string | null = null;
  const file = fd.get("screenshot");
  if (file instanceof File && file.size > 0) {
    const ext = IMAGE[file.type];
    if (!ext) return done(false, "Screenshot harus PNG, JPG, atau WebP.");
    if (file.size > 5 * 1024 * 1024) return done(false, "Screenshot maksimal 5 MB.");
    screenshot = `${userId}/${randomUUID()}.${ext}`;
    const { error } = await supabase.storage.from("platform-requests").upload(screenshot, file, { contentType: file.type, upsert: false });
    if (error) return done(false, `Screenshot belum terunggah: ${error.message}`);
  }
  const { error } = await supabase.from("change_requests").insert({
    area, kind, priority, title: title.slice(0, 140), body: body.slice(0, 4000), page_url: pageUrl, screenshot_path: screenshot, created_by: userId,
  });
  if (error) return done(false, error.message);
  revalidatePath("/admin", "layout");
  return done(true, "Permintaan tersimpan. Tim serahin mengerjakannya sebagai PR untuk Bapak setujui.");
}

export async function updateChangeRequest(id: string, _prev: State, fd: FormData): Promise<State> {
  const { supabase } = await requireAdmin();
  if (!UUID.test(id)) return done(false, "Permintaan tidak dikenal.");
  const status = String(fd.get("status") ?? "");
  if (!["baru", "dikerjakan", "selesai", "ditolak"].includes(status)) return done(false, "Status tidak dikenal.");
  const response = String(fd.get("response") ?? "").trim().slice(0, 2000) || null;
  const { error } = await supabase.from("change_requests").update({ status, response }).eq("id", id);
  if (error) return done(false, error.message);
  revalidatePath("/admin", "layout");
  return done(true, "Tersimpan.");
}

/** Live change for one AI employee: a new version of its extra instructions and model, effective on the next job. */
export async function saveEmployeeVersion(employeeId: string, tenantId: string | null, _prev: State, fd: FormData): Promise<State> {
  const { supabase } = await requireAdmin();
  if (!employee(employeeId)) return done(false, "Karyawan AI tidak dikenal.");
  if (tenantId && !UUID.test(tenantId)) return done(false, "Tenant tidak dikenal.");
  const instructions = String(fd.get("instructions") ?? "").trim();
  const route = String(fd.get("model_route") ?? "").trim();
  if (instructions.length > 4000) return done(false, "Arahan maksimal 4.000 karakter.");
  if (route && !ROUTE.test(route)) return done(false, `Format model tidak valid: ${route}. Contoh: apimart:claude-sonnet-5-5`);
  const { data, error } = await supabase.rpc("admin_save_employee_version", {
    p_employee: employeeId, p_tenant: tenantId, p_instructions: instructions, p_model_route: route || null,
    p_note: String(fd.get("note") ?? ""), p_restore_from: null,
  });
  if (error) return done(false, error.message);
  revalidatePath(`/admin/karyawan/${employeeId}`);
  return done(true, `Versi ${data} aktif. Berlaku mulai kerja berikutnya.`);
}

export async function restoreEmployeeVersion(employeeId: string, versionId: string): Promise<void> {
  const { supabase } = await requireAdmin();
  if (!UUID.test(versionId)) return;
  const { data: v } = await supabase.from("employee_versions")
    .select("employee_id, tenant_id, version, instructions, model_route").eq("id", versionId).single();
  if (!v || v.employee_id !== employeeId) return;
  await supabase.rpc("admin_save_employee_version", {
    p_employee: employeeId, p_tenant: v.tenant_id, p_instructions: v.instructions, p_model_route: v.model_route,
    p_note: `Dipulihkan dari versi ${v.version}`, p_restore_from: v.version,
  });
  revalidatePath(`/admin/karyawan/${employeeId}`);
}

export async function saveCreditQuota(tenantId: string, _prev: State, fd: FormData): Promise<State> {
  const { supabase } = await requireAdmin();
  if (!UUID.test(tenantId)) return done(false, "Tenant tidak dikenal.");
  const raw = String(fd.get("quota") ?? "").replace(/[^\d]/g, "");
  const { error } = await supabase.rpc("admin_set_tenant_credit_quota", { p_tenant: tenantId, p_quota: raw ? Number(raw) : null });
  if (error) return done(false, error.message);
  revalidatePath("/admin/kredit");
  revalidatePath(`/admin/tenant/${tenantId}`);
  return done(true, raw ? "Jatah tersimpan." : "Jatah dikosongkan.");
}

export async function saveCreditSetting(name: string, _prev: State, fd: FormData): Promise<State> {
  const { supabase } = await requireAdmin();
  if (!/^CREDIT_[A-Z_]{3,30}$/.test(name)) return done(false, "Pengaturan tidak dikenal.");
  const value = String(fd.get("value") ?? "").trim().replace(",", ".");
  const { error } = await supabase.rpc("admin_set_platform_setting", { p_name: name, p_value: value });
  if (error) return done(false, error.message);
  revalidatePath("/admin", "layout");
  return done(true, value ? "Tersimpan. Semua angka kredit dihitung ulang." : "Dikosongkan: kembali ke usulan cetak biru.");
}
