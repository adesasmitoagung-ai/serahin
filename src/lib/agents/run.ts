import "server-only";
import { z } from "zod";
import { jsonrepair } from "jsonrepair";
import type { Tx } from "@/lib/db/agent";
import { chatWithFallback, routesFor } from "@/lib/ai/providers";
import { loadPlatformConfig } from "@/lib/secrets";
import { employeeIdForRun } from "@/lib/workforce/catalog";
import { agents, type AgentName, type TenantContext } from "./registry";

export async function loadTenantContext(tx: Tx): Promise<TenantContext & { ai: Record<string, unknown>; raw: Record<string, unknown> }> {
  const [row] = await tx`
    select t.name, c.* from public.tenants t join public.tenant_config c on c.tenant_id = t.id
    where t.id = app.current_tenant()`;
  if (!row) throw new Error("tenant not in scope");
  return { name: row.name, voice: row.voice, offer: row.offer, ai: row.ai, raw: row };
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
  const routes = routesFor(name, def.tier, ctx.ai as never);
  const messages: { role: "system" | "user" | "assistant"; content: string }[] = [
    { role: "system", content: def.system(ctx) },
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
      values (app.current_tenant(), ${jobId}, ${name}, ${employeeIdForRun(name)}, ${res.route}, ${res.inputTokens}, ${res.outputTokens},
              ${res.costUsd}, ${res.costIdr}, ${Date.now() - started}, ${ok}, ${ok ? null : lastErr})`;
    if (ok) return parsed!.data as z.infer<(typeof agents)[N]["schema"]>;
    // Never send an empty assistant turn: Bedrock-backed models reject empty text blocks.
    if (res.text.trim()) messages.push({ role: "assistant", content: res.text });
    messages.push({ role: "user", content: `Output tidak valid terhadap skema:\n${lastErr}\nKirim ulang JSON yang valid saja.` });
  }
  throw new Error(`${name}: contract violation: ${lastErr}`);
}
