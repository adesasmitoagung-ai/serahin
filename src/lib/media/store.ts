import "server-only";
import { env } from "@/lib/env";
import { getSecret } from "@/lib/secrets";

/**
 * Copy a rendered file from the provider's temporary URL into the private `tenant-files` bucket,
 * under `<tenant_id>/media/...`. The worker has no user session, so this uses the Supabase secret key
 * (Pusat Kendali, then env SUPABASE_SECRET_KEY),
 * and only ever writes inside the tenant folder given by the job's scope (never from input).
 * Returns null while the key is not configured: the asset then keeps the provider URL until it expires.
 */
export async function storageConfigured() {
  return !!(await getSecret("SUPABASE_SECRET_KEY"));
}

export async function persistFromUrl(tenantId: string, name: string, url: string, headers?: Record<string, string>): Promise<string | null> {
  const secret = await getSecret("SUPABASE_SECRET_KEY");
  if (!secret) return null;
  if (!/^[0-9a-f-]{36}$/.test(tenantId)) throw new Error("tenant id tidak valid");
  // headers: only for providers whose download needs their key (SnapGen /content). Never user input.
  const src = await fetch(url, { headers, redirect: "follow", signal: AbortSignal.timeout(120_000) });
  if (!src.ok) throw new Error(`Unduh hasil ${src.status}`);
  const type = src.headers.get("content-type") ?? "application/octet-stream";
  const ext = type.includes("png") ? "png" : type.includes("jpeg") || type.includes("jpg") ? "jpg" : type.includes("webp") ? "webp" : type.includes("mp4") ? "mp4" : "bin";
  const path = `${tenantId}/media/${name.replace(/[^a-zA-Z0-9_-]/g, "")}.${ext}`;
  const up = await fetch(`${env.supabaseUrl()}/storage/v1/object/tenant-files/${path}`, {
    method: "POST",
    headers: { apikey: secret, authorization: `Bearer ${secret}`, "content-type": type, "x-upsert": "true" },
    body: Buffer.from(await src.arrayBuffer()),
    signal: AbortSignal.timeout(120_000),
  });
  if (!up.ok) throw new Error(`Simpan file ${up.status}: ${(await up.text()).slice(0, 200)}`);
  return path;
}

/** Path aman di dalam folder tenant: hanya huruf, angka, garis bawah, strip, titik, dan garis miring. */
function tenantPath(tenantId: string, rel: string) {
  if (!/^[0-9a-f-]{36}$/.test(tenantId)) throw new Error("tenant id tidak valid");
  if (!/^[a-zA-Z0-9_\-./]{1,200}$/.test(rel) || rel.includes("..")) throw new Error("path file tidak valid");
  return `${tenantId}/${rel}`;
}

async function storageKey() {
  const secret = await getSecret("SUPABASE_SECRET_KEY");
  if (!secret) throw new Error("Penyimpanan file belum dikonfigurasi di Pusat Kendali serahin.");
  return secret;
}

/** Simpan bytes (suara, video hasil susun) ke `tenant-files/<tenant_id>/<rel>`. Mengembalikan path. */
export async function putObject(tenantId: string, rel: string, body: Buffer, type: string): Promise<string> {
  const secret = await storageKey();
  const path = tenantPath(tenantId, rel);
  const up = await fetch(`${env.supabaseUrl()}/storage/v1/object/tenant-files/${path}`, {
    method: "POST",
    headers: { apikey: secret, authorization: `Bearer ${secret}`, "content-type": type, "x-upsert": "true" },
    body: new Uint8Array(body),
    signal: AbortSignal.timeout(120_000),
  });
  if (!up.ok) throw new Error(`Simpan file ${up.status}: ${(await up.text()).slice(0, 200)}`);
  return path;
}

/** Baca file milik tenant yang sedang dikerjakan; path di luar folder tenant ditolak. */
export async function getObject(tenantId: string, path: string): Promise<Buffer> {
  if (!path.startsWith(`${tenantId}/`)) throw new Error("file bukan milik workspace ini");
  const secret = await storageKey();
  const res = await fetch(`${env.supabaseUrl()}/storage/v1/object/tenant-files/${path}`, {
    headers: { apikey: secret, authorization: `Bearer ${secret}` },
    signal: AbortSignal.timeout(120_000),
  });
  if (!res.ok) throw new Error(`Baca file ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

/** URL sementara (signed) untuk file milik tenant, mis. foto referensi yang dikirim ke generator gambar. */
export async function signedObjectUrl(tenantId: string, path: string, seconds = 3600): Promise<string> {
  if (!path.startsWith(`${tenantId}/`) || path.includes("..")) throw new Error("file bukan milik workspace ini");
  const secret = await storageKey();
  const res = await fetch(`${env.supabaseUrl()}/storage/v1/object/sign/tenant-files/${path}`, {
    method: "POST",
    headers: { apikey: secret, authorization: `Bearer ${secret}`, "content-type": "application/json" },
    body: JSON.stringify({ expiresIn: seconds }),
    signal: AbortSignal.timeout(30_000),
  });
  const body = (await res.json().catch(() => ({}))) as { signedURL?: string };
  if (!res.ok || !body.signedURL) throw new Error(`Tanda tangan file ${res.status}`);
  return `${env.supabaseUrl()}/storage/v1${body.signedURL}`;
}
