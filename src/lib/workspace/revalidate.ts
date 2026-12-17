import "server-only";
import { revalidatePath } from "next/cache";

/**
 * Segarkan halaman workspace di kedua pintu: dashboard klien dan halaman tenant di Pusat Kendali.
 * `sub` = segmen fitur ("" untuk Kantor tim).
 */
export function revalidateWorkspace(slug: string, sub = "", type?: "layout" | "page") {
  revalidatePath(sub ? `/t/${slug}/${sub}` : `/t/${slug}`, type);
  // Pintu Pusat: semua halaman fitur tenant ada di bawah satu route /admin/tenant/[id]/ruang/[[...path]].
  revalidatePath("/admin/tenant/[id]/ruang", "layout");
}

const ADMIN_BASE = /^\/admin\/tenant\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/ruang$/i;

/**
 * Base tujuan redirect setelah aksi form. Form di pintu Pusat mengirim field tersembunyi `_base`;
 * hanya pola /admin/tenant/<uuid>/ruang yang diterima, selain itu kembali ke dashboard klien.
 */
export function workspaceBase(formData: FormData | null | undefined, slug: string): string {
  const b = String(formData?.get("_base") ?? "");
  return ADMIN_BASE.test(b) ? b : `/t/${slug}`;
}
