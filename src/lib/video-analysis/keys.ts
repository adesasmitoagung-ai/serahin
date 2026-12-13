import "server-only";
import { getSecret } from "@/lib/secrets";

/** Keys come from Pusat Kendali (Kunci Provider, stored in Vault) with the env var as fallback. */
export function videoKey(name: "APIMART_API_KEY" | "APIFY_TOKEN"): Promise<string | undefined> {
  return getSecret(name);
}
