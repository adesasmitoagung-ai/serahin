import "server-only";

function req(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing env ${name}`);
  return v;
}

export const env = {
  supabaseUrl: () => req("NEXT_PUBLIC_SUPABASE_URL"),
  supabaseAnonKey: () => req("NEXT_PUBLIC_SUPABASE_ANON_KEY"),
  /** Postgres URL that logs in as the restricted `agent_runtime` role (never service_role). */
  agentDbUrl: () => req("AGENT_DATABASE_URL"),
  /** Optional: if unset, the worker token is verified against Supabase Vault (`cron_secret`). */
  cronSecret: () => process.env.CRON_SECRET || null,
  appUrl: () => process.env.APP_URL ?? "http://localhost:3000",
  heygenKey: () => req("HEYGEN_API_KEY"),
  heygenWebhookToken: () => req("HEYGEN_WEBHOOK_TOKEN"),
  usdIdr: () => Number(process.env.USD_IDR ?? 16500),
};
