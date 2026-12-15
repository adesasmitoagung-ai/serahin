import "server-only";
import { vocabOf, type Vocab } from "@/lib/workspace/vocab";
import { z } from "zod";
import { jsonrepair } from "jsonrepair";
import type { Tx } from "@/lib/db/agent";
import { chatWithFallback, routesFor } from "@/lib/ai/providers";
import { loadPlatformConfig } from "@/lib/secrets";
import { employeeIdForRun } from "@/lib/workforce/catalog";
import { agents, type AgentName, type TenantContext } from "./registry";

export async function loadTenantContext(tx: Tx): Promise<TenantContext & { ai: Record<string, unknown>; raw: Record<string, unknown>; vocab: Vocab }> {
  const [row] = await tx`
    select t.name, c.* from public.tenants t join public.tenant_config c on c.tenant_id = t.id
    where t.id = app.current_tenant()`;
  if (!row) throw new Error("tenant not in scope");
  return { name: row.name, voice: row.voice, offer: row.offer, ai: row.ai, raw: row, vocab: vocabOf(row.branding as { business?: string } | null) };
}

function extractJson(text: string): unknown {
  const t = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/```$/, "");
  const start = t.indexOf("{");
  const end = t.lastIndexOf("}");
  const body = start >= 0 ? t.slice(start, end > start ? end + 1 : undefined) : t;
  try {
    return JSON.parse(body);
  } catch {
    // Long kits sometimes come back with a stray quote or a cut-off tail; repair before spending a retry.
    return JSON.parse(jsonrepair(body));
  }
}

type Override = { scope: "global" | "tenant"; instructions: string; model_route: string | null };

/**
 * Live settings the owner set for this AI employee in Pusat Kendali (latest global version, then the
 * tenant's own). Read inside a savepoint so a database without the migration keeps working.
 */
export async function employeeOverrides(tx: Tx, employeeId: string | null): Promise<Override[]> {
  if (!employeeId) return [];
  try {
    const rows = await tx.savepoint((sp) => sp<Override[]>`select scope, instructions, model_route from app.employee_overrides(${employeeId})`);
    return [...rows].sort((a, b) => (a.scope === b.scope ? 0 : a.scope === "global" ? -1 : 1));
  } catch {
    return [];
  }
}

/** Extra instructions appended to the agent's own prompt; the tenant's text comes last so it wins. */
export function withOverrides(system: string, overrides: Override[]): string {
  const extra = overrides.map((o) => o.instructions.trim()).filter(Boolean);
  return extra.length ? `${system}\n\nArahan tambahan dari tim serahin (wajib diikuti, tetap patuhi skema JSON):\n${extra.map((e) => `- ${e}`).join("\n")}` : system;
}

/**
 * Run one agent: build prompt, call the gateway (with fallback), validate the JSON
 * contract (one repair retry), and log tokens + cost in agent_runs.
 */
export async function runAgent<N extends AgentName>(
  tx: Tx,
  name: N,
  userPrompt: string,
  jobId: string | null,
): Promise<z.infer<(typeof agents)[N]["schema"]>> {
  const def = agents[name];
  const ctx = await loadTenantContext(tx);
  await loadPlatformConfig();
  const employeeId = employeeIdForRun(name);
  const overrides = await employeeOverrides(tx, employeeId);
  // Model set for this employee in Pusat Kendali goes first; tenant override beats global.
  const liveRoute = overrides.findLast((o) => o.model_route)?.model_route ?? null;
  const base = routesFor(name, def.tier, ctx.ai as never);
  const routes = liveRoute ? [liveRoute, ...base.filter((r) => r !== liveRoute)] : base;
  const messages: { role: "system" | "user" | "assistant"; content: string }[] = [
    { role: "system", content: withOverrides(def.system(ctx), overrides) },
    { role: "user", content: userPrompt },
  ];
  const started = Date.now();
  let lastErr = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await chatWithFallback(routes, messages, { json: true, temperature: def.temperature, maxTokens: 8000 });
    let parsed: z.ZodSafeParseResult<unknown> | null = null;
    try {
      parsed = def.schema.safeParse(extractJson(res.text));
    } catch (e) {
      lastErr = `invalid JSON: ${(e as Error).message}`;
    }
    const ok = !!parsed?.success;
    if (parsed && !parsed.success) lastErr = z.prettifyError(parsed.error).slice(0, 1500);
    await tx`
      insert into public.agent_runs (tenant_id, job_id, agent, employee_id, model, input_tokens, output_tokens, cost_usd, cost_idr, duration_ms, ok, error)
      values (app.current_tenant(), ${jobId}, ${name}, ${employeeId}, ${res.route}, ${res.inputTokens}, ${res.outputTokens},
              ${res.costUsd}, ${res.costIdr}, ${Date.now() - started}, ${ok}, ${ok ? null : lastErr})`;
    if (ok) return parsed!.data as z.infer<(typeof agents)[N]["schema"]>;
    // Never send an empty assistant turn: Bedrock-backed models reject empty text blocks.
    if (res.text.trim()) messages.push({ role: "assistant", content: res.text });
    messages.push({ role: "user", content: `Output tidak valid terhadap skema:\n${lastErr}\nKirim ulang JSON yang valid saja.` });
  }
  throw new Error(`${name}: contract violation: ${lastErr}`);
}
