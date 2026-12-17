"use server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin/auth";
import { EMPLOYEES } from "@/lib/workforce/catalog";

type State = { ok: boolean; msg?: string; at?: number };
const done = (ok: boolean, msg: string): State => ({ ok, msg, at: Date.now() });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LABEL: Record<string, string> = { active: "direkrut", trial: "dibuka masa coba", paused: "dijeda", cancelled: "dilepas" };

/**
 * Rekrut, jeda, atau lepas satu karyawan AI di satu tenant. Tenant dari URL halaman (di-bind), bukan dari form;
 * id karyawan harus ada di katalog dan sudah dibangun. Database memeriksa super-admin lagi (admin_set_tenant_employee).
 */
export async function setTenantEmployee(tenantId: string, _prev: State, fd: FormData): Promise<State> {
  const { supabase } = await requireAdmin();
  if (!UUID.test(tenantId)) return done(false, "Tenant tidak dikenal.");
  const id = String(fd.get("employee") ?? "");
  const status = String(fd.get("status") ?? "");
  const e = EMPLOYEES.find((x) => x.id === id);
  if (!e || e.status === "soon") return done(false, "Karyawan ini belum bisa direkrut.");
  if (!LABEL[status]) return done(false, "Pilihan tidak dikenal.");
  const { error } = await supabase.rpc("admin_set_tenant_employee", { p_tenant: tenantId, p_employee: id, p_status: status });
  if (error) return done(false, error.message);
  // Menu klien, ruang kerja di Pusat, dan halaman tenant ini membaca daftar karyawan aktif.
  revalidatePath("/t/[slug]", "layout");
  revalidatePath("/admin/tenant/[id]/ruang", "layout");
  revalidatePath(`/admin/tenant/${tenantId}`);
  return done(true, `${e.name} ${LABEL[status]}.`);
}
