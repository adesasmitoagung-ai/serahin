import "server-only";
import { agentSql } from "@/lib/db/agent";

/**
 * Provider keys for video analysis. Pusat Kendali keeps provider keys in Supabase Vault and
 * exposes them to the worker role through app.provider_secrets(); this reads them there first,
 * so a key entered once in "Kunci Provider" works here too. Until that page is live (function
 * missing), it falls back to the env var of the same name. Keys are cached for a minute.
 * When Pusat Kendali merges, this file can become a re-export of getSecret from @/lib/secrets.
 */
type Name = "APIMART_API_KEY" | "APIFY_TOKEN";
const TTL_MS = 60_000;
const g = globalThis as unknown as { __videoKeys?: { at: number; keys: Map<string, string> } };

async function vault(): Promise<Map<string, string>> {
  const c = g.__videoKeys;
  if (c && Date.now() - c.at < TTL_MS) return c.keys;
  let keys = new Map<string, string>();
  try {
    const rows = await agentSql()<{ name: string; value: string }[]>`select name, value from app.provider_secrets()`;
    keys = new Map(rows.map((r) => [r.name, r.value]));
  } catch {
    // Pusat Kendali not applied yet: env only.
  }
  g.__videoKeys = { at: Date.now(), keys };
  return keys;
}

export async function videoKey(name: Name): Promise<string | undefined> {
  return (await vault()).get(name) || process.env[name] || undefined;
}
