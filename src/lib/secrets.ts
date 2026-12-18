import "server-only";
import { agentSql } from "@/lib/db/agent";

/**
 * Central provider keys and platform defaults, set by the serahin super-admin in Pusat Kendali.
 * Keys live encrypted in Supabase Vault; the worker role reads them through app.provider_secrets().
 * Order of precedence: Pusat Kendali value, then the env var of the same name, then the code default.
 * Tenants never see or enter keys.
 */
export const PROVIDER_KEYS = [
  "APIMART_API_KEY",
  "SUMOPOD_API_KEY",
  "OPENROUTER_API_KEY",
  "APIFY_TOKEN",
  "YOUTUBE_API_KEY",
  "HEYGEN_API_KEY",
  "SNAPGEN_API_KEY",
  "SUPABASE_SECRET_KEY",
  "GOOGLE_TTS_API_KEY",
  "GEMINI_API_KEY",
  "QWEN_API_KEY",
  "INSTAGRAM_APP_ID",
  "INSTAGRAM_APP_SECRET",
] as const;
export type ProviderKey = (typeof PROVIDER_KEYS)[number];

export const PLATFORM_SETTINGS = [
  "AI_ROUTE_WRITER",
  "AI_ROUTE_FAST",
  "AI_FALLBACK_ROUTES",
  "AI_ROUTE_EMBEDDING",
  "MEDIA_IMAGE_MODEL",
  "APIMART_VIDEO_MODEL",
  "STUDIO_TTS_VOICE",
  "STUDIO_GEMINI_TTS_MODEL",
  "QWEN_WORKSPACE_ID",
  "QWEN_TTS_MODEL",
] as const;
export type PlatformSetting = (typeof PLATFORM_SETTINGS)[number];

const TTL_MS = 60_000;
const g = globalThis as unknown as {
  __platform?: { keys: Map<string, string>; settings: Map<string, string>; at: number };
  __platformLoading?: Promise<void> | null;
};

/**
 * Refresh the cache (at most once a minute unless forced). Safe to call often: the worker calls it
 * at the start of every tick and every async key reader awaits it. On error (migration not applied,
 * database unreachable) the env fallback keeps working and the next call retries.
 */
export async function loadPlatformConfig(force = false): Promise<void> {
  const c = g.__platform;
  if (!force && c && Date.now() - c.at < TTL_MS) return;
  if (g.__platformLoading) return g.__platformLoading;
  g.__platformLoading = (async () => {
    try {
      const sql = agentSql();
      const [keys, settings] = await Promise.all([
        sql<{ name: string; value: string }[]>`select name, value from app.provider_secrets()`,
        sql<{ name: string; value: string }[]>`select name, value from app.platform_setting_values()`,
      ]);
      g.__platform = {
        keys: new Map(keys.map((r) => [r.name, r.value])),
        settings: new Map(settings.map((r) => [r.name, r.value])),
        at: Date.now(),
      };
    } catch (e) {
      console.warn("[secrets] Pusat Kendali belum terbaca, memakai env:", (e as Error).message.slice(0, 200));
      // Keep what we had; retry in about 10 seconds instead of on every call.
      g.__platform = { keys: c?.keys ?? new Map(), settings: c?.settings ?? new Map(), at: Date.now() - TTL_MS + 10_000 };
    } finally {
      g.__platformLoading = null;
    }
  })();
  return g.__platformLoading;
}

/** Sync read from the cache. Call loadPlatformConfig() first in the same request or worker tick. */
export function secret(name: ProviderKey): string | undefined {
  return g.__platform?.keys.get(name) || process.env[name] || undefined;
}

/** Async read that refreshes the cache when needed. */
export async function getSecret(name: ProviderKey): Promise<string | undefined> {
  await loadPlatformConfig();
  return secret(name);
}

/** Platform default (model routes, media models). Sync: same cache rule as secret(). */
export function setting(name: PlatformSetting): string | undefined {
  return g.__platform?.settings.get(name) || process.env[name] || undefined;
}

/** Where a key currently comes from, for the admin page. Never returns the value. */
export function keySource(name: ProviderKey, inVault: boolean): "pusat" | "env" | "kosong" {
  if (inVault) return "pusat";
  return process.env[name] ? "env" : "kosong";
}
