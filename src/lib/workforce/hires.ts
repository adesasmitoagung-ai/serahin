import "server-only";
import type { Tx } from "@/lib/db/agent";
import { employee, employeeForJob, isPlatformJob } from "./catalog";

/** Job milik karyawan yang tidak direkrut tenant: gagal permanen, tidak di-retry. */
export class NotHiredError extends Error {
  constructor(public employeeId: string, kind: string) {
    super(`${employee(employeeId)?.name ?? employeeId} belum direkrut di workspace ini (job ${kind}). Aktifkan karyawan ini dulu.`);
    this.name = "NotHiredError";
  }
}

/** Biaya bulan ini sudah mencapai batas yang diatur tim serahin: job gagal tanpa retry. */
export class CostCapError extends Error {
  // Pesan ini tersimpan di jobs.last_error yang terbaca klien: jangan memuat angka biaya rupiah.
  constructor(public capIdr: number, public spentIdr: number) {
    super("Batas pemakaian bulan ini tercapai. Hubungi tim serahin untuk menambah kuota.");
    this.name = "CostCapError";
  }
}

let capReady = false;
async function costCapReady(tx: Tx) {
  if (capReady) return true;
  const [r] = await tx`select to_regprocedure('app.tenant_cost_status()') is not null as ok`;
  capReady = !!r?.ok;
  return capReady;
}

// Sampai migrasi tenant_employees diterapkan, gate dibiarkan terbuka supaya deploy tidak memutus tenant yang ada.
let tableReady = false;

async function hiresTableReady(tx: Tx) {
  if (tableReady) return true;
  const [r] = await tx`select to_regclass('public.tenant_employees') is not null as ok`;
  tableReady = !!r?.ok;
  return tableReady;
}

/**
 * Pastikan job boleh jalan untuk tenant yang sedang di-scope: job platform selalu boleh,
 * job karyawan hanya bila karyawannya aktif. Job tanpa pemilik di katalog ditolak (zero-overlap).
 */
export async function assertJobAllowed(tx: Tx, kind: string) {
  if (isPlatformJob(kind)) return;
  const owner = employeeForJob(kind);
  if (!owner) throw new Error(`job ${kind} tidak punya pemilik di katalog karyawan`);
  if (!(await hiresTableReady(tx))) return;
  const [r] = await tx`select app.employee_active(app.current_tenant(), ${owner.id}) as ok`;
  if (!r?.ok) throw new NotHiredError(owner.id, kind);
  // Polls only collect results that are already paid for, so they never stop at the cap.
  if (!kind.endsWith("_poll") && (await costCapReady(tx))) {
    const [c] = await tx`select cap_idr, spent_idr from app.tenant_cost_status()`;
    if (c?.cap_idr != null && Number(c.spent_idr) >= Number(c.cap_idr)) throw new CostCapError(Number(c.cap_idr), Number(c.spent_idr));
  }
}

/** Daftar id karyawan aktif tenant yang sedang di-scope. */
export async function activeEmployeeIds(tx: Tx): Promise<string[]> {
  if (!(await hiresTableReady(tx))) return [];
  const rows = await tx`
    select employee_id from public.tenant_employees
    where tenant_id = app.current_tenant() and status in ('trial','active')
      and starts_at <= now() and (ends_at is null or ends_at > now())`;
  return rows.map((r) => r.employee_id as string);
}
