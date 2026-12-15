import "server-only";
import { getSecret } from "@/lib/secrets";
import { env } from "@/lib/env";

/**
 * Klien Instagram API with Instagram Login (graph.instagram.com). Hanya dipakai di server.
 * - App ID/Secret dari Pusat Kendali (Vault) dengan env sebagai cadangan; tidak pernah ke browser.
 * - Token akun tenant tidak pernah dicatat di log atau pesan error (disamarkan lewat `scrub`).
 * - Base URL bisa ditimpa env supaya tes lokal memakai scripts/mock-providers.mjs, tanpa panggilan ke Meta.
 */
export const IG_SCOPES = ["instagram_business_basic", "instagram_business_content_publish"] as const;

const version = () => process.env.INSTAGRAM_GRAPH_VERSION ?? "v25.0";
const graphBase = () => process.env.INSTAGRAM_GRAPH_BASE ?? "https://graph.instagram.com";
const apiBase = () => process.env.INSTAGRAM_API_BASE ?? "https://api.instagram.com";
const wwwBase = () => process.env.INSTAGRAM_WWW_BASE ?? "https://www.instagram.com";

export const callbackUrl = () => `${env.appUrl().replace(/\/$/, "")}/api/channels/instagram/callback`;

export class InstagramError extends Error {
  constructor(message: string, public status: number, public code?: number) {
    super(message);
    this.name = "InstagramError";
  }
  /** Token kedaluwarsa atau dicabut pemilik akun: perlu hubungkan ulang. */
  get tokenInvalid() {
    return this.code === 190 || this.status === 401;
  }
}

export async function appCredentials(): Promise<{ id: string; secret: string } | null> {
  const [id, secret] = await Promise.all([getSecret("INSTAGRAM_APP_ID"), getSecret("INSTAGRAM_APP_SECRET")]);
  return id && secret ? { id, secret } : null;
}

function scrub(text: string, ...secrets: (string | undefined)[]) {
  let out = text;
  for (const s of secrets) if (s) out = out.split(s).join("***");
  return out.slice(0, 300);
}

async function call<T>(url: string, init: RequestInit, ...secrets: (string | undefined)[]): Promise<T> {
  const res = await fetch(url, { ...init, cache: "no-store", signal: AbortSignal.timeout(30_000) });
  const text = await res.text();
  let body: unknown = null;
  try { body = JSON.parse(text); } catch { /* bukan JSON */ }
  if (!res.ok) {
    const e = (body as { error?: { message?: string; code?: number; error_message?: string } } | null)?.error;
    const msg = e?.message ?? (body as { error_message?: string } | null)?.error_message ?? text;
    throw new InstagramError(`Instagram ${res.status}: ${scrub(String(msg), ...secrets)}`, res.status, e?.code);
  }
  return body as T;
}

/** Alamat login Instagram untuk tombol Hubungkan Instagram. `state` = token CSRF dari cookie httpOnly. */
export function authorizeUrl(appId: string, state: string): string {
  const q = new URLSearchParams({
    client_id: appId, redirect_uri: callbackUrl(), response_type: "code", scope: IG_SCOPES.join(","), state,
  });
  return `${wwwBase()}/oauth/authorize?${q}`;
}

/** Kode dari redirect → token pendek → token jangka panjang (±60 hari) + akun yang login. */
export async function exchangeCode(code: string): Promise<{ token: string; expiresIn: number; accountId: string; username: string; scopes: string[] }> {
  const app = await appCredentials();
  if (!app) throw new Error("Kunci app Instagram belum diisi di Pusat Kendali.");
  const clean = code.replace(/#_$/, "");
  const short = await call<{ access_token?: string; permissions?: string | string[]; data?: { access_token: string; permissions?: string | string[] }[] }>(
    `${apiBase()}/oauth/access_token`,
    {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: app.id, client_secret: app.secret, grant_type: "authorization_code", redirect_uri: callbackUrl(), code: clean }),
    },
    app.secret, clean,
  );
  const first = short.data?.[0] ?? short;
  const shortToken = first.access_token;
  if (!shortToken) throw new Error("Instagram tidak mengembalikan token.");
  const perms = Array.isArray(first.permissions) ? first.permissions : String(first.permissions ?? "").split(",");
  const long = await call<{ access_token: string; expires_in: number }>(
    `${graphBase()}/access_token?${new URLSearchParams({ grant_type: "ig_exchange_token", client_secret: app.secret, access_token: shortToken })}`,
    {}, app.secret, shortToken,
  );
  const me = await profile(long.access_token);
  return { token: long.access_token, expiresIn: Number(long.expires_in) || 0, accountId: me.id, username: me.username, scopes: perms.map((p) => p.trim()).filter(Boolean) };
}

export async function profile(token: string): Promise<{ id: string; username: string; accountType?: string }> {
  const r = await call<{ user_id?: string | number; id?: string; username: string; account_type?: string }>(
    `${graphBase()}/${version()}/me?${new URLSearchParams({ fields: "user_id,username,account_type", access_token: token })}`, {}, token,
  );
  return { id: String(r.user_id ?? r.id ?? ""), username: r.username, accountType: r.account_type };
}

/** Perpanjang token jangka panjang (syarat Meta: umur token minimal 24 jam dan belum kedaluwarsa). */
export async function refreshToken(token: string): Promise<{ token: string; expiresIn: number }> {
  const r = await call<{ access_token: string; expires_in: number }>(
    `${graphBase()}/refresh_access_token?${new URLSearchParams({ grant_type: "ig_refresh_token", access_token: token })}`, {}, token,
  );
  return { token: r.access_token, expiresIn: Number(r.expires_in) || 0 };
}

export type ContainerInput =
  | { kind: "IMAGE"; imageUrl: string; caption?: string; carouselItem?: boolean }
  | { kind: "REELS"; videoUrl: string; caption?: string; coverUrl?: string }
  | { kind: "VIDEO_ITEM"; videoUrl: string }
  | { kind: "STORIES"; imageUrl?: string; videoUrl?: string }
  | { kind: "CAROUSEL"; children: string[]; caption?: string };

function containerBody(c: ContainerInput): Record<string, unknown> {
  switch (c.kind) {
    case "IMAGE": return c.carouselItem ? { image_url: c.imageUrl, is_carousel_item: true } : { image_url: c.imageUrl, caption: c.caption };
    case "REELS": return { media_type: "REELS", video_url: c.videoUrl, caption: c.caption, ...(c.coverUrl ? { cover_url: c.coverUrl } : {}) };
    case "VIDEO_ITEM": return { media_type: "VIDEO", video_url: c.videoUrl, is_carousel_item: true };
    case "STORIES": return { media_type: "STORIES", ...(c.videoUrl ? { video_url: c.videoUrl } : { image_url: c.imageUrl }) };
    case "CAROUSEL": return { media_type: "CAROUSEL", children: c.children.join(","), caption: c.caption };
  }
}

export async function createContainer(token: string, accountId: string, c: ContainerInput): Promise<string> {
  const r = await call<{ id: string }>(`${graphBase()}/${version()}/${accountId}/media`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify(containerBody(c)),
  }, token);
  return r.id;
}

export type ContainerStatus = "EXPIRED" | "ERROR" | "FINISHED" | "IN_PROGRESS" | "PUBLISHED";
export async function containerStatus(token: string, containerId: string): Promise<{ status: ContainerStatus; detail?: string }> {
  const r = await call<{ status_code: ContainerStatus; status?: string }>(
    `${graphBase()}/${version()}/${containerId}?fields=status_code,status`, { headers: { authorization: `Bearer ${token}` } }, token,
  );
  return { status: r.status_code, detail: r.status };
}

export async function publishContainer(token: string, accountId: string, containerId: string): Promise<string> {
  const r = await call<{ id: string }>(`${graphBase()}/${version()}/${accountId}/media_publish`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ creation_id: containerId }),
  }, token);
  return r.id;
}

export async function mediaPermalink(token: string, mediaId: string): Promise<string | null> {
  try {
    const r = await call<{ permalink?: string }>(`${graphBase()}/${version()}/${mediaId}?fields=permalink`, { headers: { authorization: `Bearer ${token}` } }, token);
    return r.permalink ?? null;
  } catch {
    return null;
  }
}

/** Sisa kuota posting API 24 jam (batas Meta 100 per akun). null bila Meta tidak menjawab. */
export async function publishingQuota(token: string, accountId: string): Promise<{ used: number; total: number } | null> {
  try {
    const r = await call<{ data?: { quota_usage?: number; config?: { quota_total?: number } }[] }>(
      `${graphBase()}/${version()}/${accountId}/content_publishing_limit?fields=quota_usage,config`, { headers: { authorization: `Bearer ${token}` } }, token,
    );
    const d = r.data?.[0];
    return d ? { used: Number(d.quota_usage ?? 0), total: Number(d.config?.quota_total ?? 100) } : null;
  } catch {
    return null;
  }
}
