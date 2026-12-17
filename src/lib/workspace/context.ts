import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import { requireTenant } from "@/lib/tenant";
import { requireAdmin } from "@/lib/admin/auth";
import { EMPLOYEES } from "@/lib/workforce/catalog";
import { featureFor, featureVisible, toStates, type FeatureStates } from "./features";
import { vocabOf, type Vocab } from "./vocab";

/**
 * "klien" = dashboard tenant (/t/[slug]). "pusat" = halaman tenant yang sama dibuka dari Pusat Kendali
 * oleh super-admin. Keduanya merender modul yang sama di src/features/workspace.
 */
export type WorkspaceMode = "klien" | "pusat";

type Tenant = Awaited<ReturnType<typeof requireTenant>>;

export type WorkspaceCtx = Tenant & {
  slug: string;
  /** Awal URL untuk tautan antarhalaman di pintu yang sedang dipakai. */
  base: string;
  mode: WorkspaceMode;
  /** id katalog karyawan yang sedang aktif (trial/active, dalam masa berlaku) di tenant ini. */
  active: ReadonlySet<string>;
  /** Keputusan Pusat Kendali untuk tenant ini (tahap global + nyala/mati per tenant). */
  features: FeatureStates;
  /** Kosakata jenis bisnis tenant (dari branding.business). */
  vocab: Vocab;
};

/**
 * Karyawan aktif tenant, dengan logika yang sama seperti app.employee_active di database.
 * Selama tabel tenant_employees belum ada (migrasi belum diterapkan), semua karyawan live dianggap aktif,
 * sama seperti gerbang worker di src/lib/workforce/hires.ts.
 */
export async function activeEmployees(supabase: Tenant["supabase"], tenantId: string): Promise<Set<string>> {
  const now = new Date().toISOString();
  const { data, error } = await supabase.from("tenant_employees")
    .select("employee_id, status, starts_at, ends_at")
    .eq("tenant_id", tenantId).in("status", ["trial", "active"]).lte("starts_at", now);
  if (error) return new Set(EMPLOYEES.filter((e) => e.status !== "soon").map((e) => e.id));
  return new Set((data ?? []).filter((r) => !r.ends_at || r.ends_at > now).map((r) => r.employee_id));
}

/**
 * Keadaan fitur dari Pusat Kendali. Selama migrasi katalog fitur belum diterapkan, RPC belum ada:
 * semua fitur memakai tahap bawaan di kode.
 */
export async function featureStates(supabase: Tenant["supabase"], tenantId: string): Promise<FeatureStates> {
  const { data, error } = await supabase.rpc("feature_states", { p_tenant: tenantId });
  return error ? toStates([]) : toStates(data as { key: string; stage: string | null; enabled: boolean | null }[]);
}

export const loadWorkspace = cache(async (slug: string, mode: WorkspaceMode = "klien"): Promise<WorkspaceCtx> => {
  // Pintu Pusat: hanya super-admin. Akses data tetap lewat keanggotaan tenant (RLS), tidak dilonggarkan.
  if (mode === "pusat") await requireAdmin();
  const t = await requireTenant(slug);
  const [active, features] = await Promise.all([activeEmployees(t.supabase, t.tenant.id), featureStates(t.supabase, t.tenant.id)]);
  const base = mode === "pusat" ? `/admin/tenant/${t.tenant.id}/ruang` : `/t/${slug}`;
  return { ...t, slug, base, mode, active, features, vocab: vocabOf(t.branding) };
});

/**
 * Pintu Pusat memakai id tenant di URL (/admin/tenant/<id>/ruang). Cari slug-nya lewat RPC admin yang sama
 * dengan halaman tenant Pusat Kendali; tenant yang tidak ada = 404.
 */
export const tenantSlugForAdmin = cache(async (tenantId: string): Promise<string> => {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(tenantId)) notFound();
  const { supabase } = await requireAdmin();
  const { data } = await supabase.rpc("admin_tenants");
  const row = ((data ?? []) as { id: string; slug: string }[]).find((r) => r.id === tenantId);
  if (!row) notFound();
  return row.slug;
});

/**
 * Untuk halaman fitur: di pintu klien, fitur yang semua karyawan pemiliknya tidak aktif, atau yang dimatikan /
 * belum dibuka di Pusat Kendali, dianggap tidak ada (404).
 * Di pintu Pusat fitur tetap bisa dibuka supaya super-admin bisa melihat dan menyiapkannya.
 */
export async function loadFeature(slug: string, segment: string, mode: WorkspaceMode = "klien"): Promise<WorkspaceCtx> {
  const ctx = await loadWorkspace(slug, mode);
  const f = featureFor(segment);
  if (mode === "klien" && f && !featureVisible(f, ctx.active, ctx.features)) notFound();
  return ctx;
}
