import "server-only";
import postgres from "postgres";
import { env } from "@/lib/env";

/**
 * Connection pool for workers/agents. It logs in as `agent_runtime`, a role with
 * no DELETE and RLS policies that only expose rows of `app.tenant_id`.
 * Every unit of work must run inside `withTenant`.
 */
const g = globalThis as unknown as { __agentSql?: postgres.Sql };
export function agentSql(): postgres.Sql {
  if (!g.__agentSql) {
    g.__agentSql = postgres(env.agentDbUrl(), { max: 5, prepare: false, idle_timeout: 20 });
  }
  return g.__agentSql;
}

export type Tx = postgres.TransactionSql;

export async function withTenant<T>(tenantId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  const out = await agentSql().begin(async (tx) => {
    await tx`select set_config('app.tenant_id', ${tenantId}, true)`;
    return fn(tx);
  });
  return out as T;
}
