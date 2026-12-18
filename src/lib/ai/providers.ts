import "server-only";
import { env } from "@/lib/env";
import { getSecret, loadPlatformConfig, secret, setting, type ProviderKey } from "@/lib/secrets";

/**
 * Pluggable AI gateway layer. Every provider here speaks the OpenAI wire format,
 * so adding one is a base URL + key. A "route" is "provider:model", e.g.
 * "apimart:claude-sonnet-5-5". Agents pick a route; tenants may override it.
 */
export type ProviderId = "apimart" | "sumopod" | "openrouter" | "gemini" | "qwen";

const PROVIDERS: Record<ProviderId, { baseUrl: string; keyEnv: ProviderKey }> = {
  apimart: { baseUrl: process.env.APIMART_BASE_URL ?? "https://api.apimart.ai/v1", keyEnv: "APIMART_API_KEY" },
  sumopod: { baseUrl: process.env.SUMOPOD_BASE_URL ?? "https://ai.sumopod.com/v1", keyEnv: "SUMOPOD_API_KEY" },
  openrouter: { baseUrl: process.env.OPENROUTER_BASE_URL ?? "https://openrouter.ai/api/v1", keyEnv: "OPENROUTER_API_KEY" },
  // Gemini API (Google AI Studio) lewat endpoint kompatibel OpenAI; key yang sama dengan suara narator cadangan.
  gemini: { baseUrl: process.env.GEMINI_OPENAI_BASE_URL ?? "https://generativelanguage.googleapis.com/v1beta/openai", keyEnv: "GEMINI_API_KEY" },
  // Qwen (Alibaba Cloud Model Studio) lewat endpoint kompatibel OpenAI. Key berlaku per region: bawaan Singapura (internasional).
  qwen: { baseUrl: process.env.QWEN_BASE_URL ?? "https://dashscope-intl.aliyuncs.com/compatible-mode/v1", keyEnv: "QWEN_API_KEY" },
};

export function parseRoute(route: string): { provider: ProviderId; model: string } {
  const i = route.indexOf(":");
  const provider = route.slice(0, i) as ProviderId;
  const model = route.slice(i + 1);
  if (i < 1 || !PROVIDERS[provider] || !model) throw new Error(`Bad AI route "${route}"`);
  return { provider, model };
}

/** Key from Pusat Kendali (Vault), falling back to the env var of the same name. */
async function providerAuth(provider: ProviderId) {
  const p = PROVIDERS[provider];
  const key = await getSecret(p.keyEnv);
  if (!key) throw new Error(`Provider ${provider} not configured (${p.keyEnv})`);
  return { baseUrl: p.baseUrl, key };
}

/** USD per 1M tokens, from env MODEL_PRICES_JSON: {"apimart:claude-sonnet-5-5":[in,out], ...} */
function prices(): Record<string, [number, number]> {
  try {
    return JSON.parse(process.env.MODEL_PRICES_JSON ?? "{}");
  } catch {
    return {};
  }
}

export type ChatResult = {
  text: string;
  route: string;
  inputTokens: number;
  outputTokens: number;
  costUsd: number | null;
  costIdr: number | null;
};

export async function chat(
  route: string,
  messages: { role: "system" | "user" | "assistant"; content: string }[],
  opts: { json?: boolean; temperature?: number; maxTokens?: number } = {},
): Promise<ChatResult> {
  const { provider, model } = parseRoute(route);
  const { baseUrl, key } = await providerAuth(provider);
  const call = (jsonMode: boolean) => fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model,
      messages,
      temperature: opts.temperature ?? 0.7,
      max_tokens: opts.maxTokens ?? 4000,
      stream: false,
      ...(jsonMode ? { response_format: { type: "json_object" } } : {}),
    }),
    signal: AbortSignal.timeout(120_000),
  });
  let res = await call(!!opts.json);
  // Some gateway models reject response_format; the contract is validated anyway, so retry without it.
  if (res.status === 400 && opts.json) res = await call(false);
  if (!res.ok) throw new Error(`${route} HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const raw = await res.text();
  const data = parseCompletion(raw);
  const text = String(data?.choices?.[0]?.message?.content ?? "");
  // An empty answer is a gateway/format problem, not a model answer: surface a snippet so it can be fixed.
  if (!text.trim()) {
    const fin = raw.match(/"finish_reason"\s*:\s*"([^"]+)"/)?.[1] ?? "?";
    throw new Error(`${route}: jawaban kosong (finish=${fin}, ${raw.length} byte, akhir: ${raw.slice(-200).replace(/\s+/g, " ")})`);
  }
  const inputTokens = data?.usage?.prompt_tokens ?? 0;
  const outputTokens = data?.usage?.completion_tokens ?? 0;
  const p = prices()[route];
  const costUsd = typeof data?.usage?.cost === "number"
    ? data.usage.cost
    : p ? (inputTokens * p[0] + outputTokens * p[1]) / 1e6 : null;
  return {
    text, route, inputTokens, outputTokens, costUsd,
    costIdr: costUsd == null ? null : Math.round(costUsd * env.usdIdr()),
  };
}

type Completion = { choices?: { message?: { content?: unknown } }[]; usage?: { prompt_tokens?: number; completion_tokens?: number; cost?: number } };

/**
 * Parse a chat completion body. Some gateways answer with an SSE stream even when stream=false,
 * so accept both a plain JSON body and "data: {...}" chunks (concatenating the deltas).
 */
/** Content can be a string, an array of blocks ({type:"text",text}) or Anthropic-style. */
function textOf(v: unknown): string {
  if (typeof v === "string") return v;
  if (Array.isArray(v)) return v.map(textOf).join("");
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    if (typeof o.text === "string") return o.text;
    if ("content" in o) return textOf(o.content);
  }
  return "";
}

export function parseCompletion(body: string): Completion {
  const t = body.trim();
  if (!t.startsWith("data:") && !t.startsWith("event:")) {
    const j = JSON.parse(t);
    const msg = j?.choices?.[0]?.message;
    // Anthropic Messages shape: { content: [{type:"text",text}], usage: {input_tokens, output_tokens} }
    let content = msg ? textOf(msg.content) : textOf(j?.content);
    // Gateways with "thinking" on sometimes leave content empty and put the answer in reasoning_content.
    if (!content.trim() && typeof msg?.reasoning_content === "string" && msg.reasoning_content.includes("{")) {
      const r: string = msg.reasoning_content;
      content = r.slice(r.indexOf("{"));
    }
    const usage = j?.usage
      ? { prompt_tokens: j.usage.prompt_tokens ?? j.usage.input_tokens, completion_tokens: j.usage.completion_tokens ?? j.usage.output_tokens, cost: j.usage.cost }
      : undefined;
    return { choices: [{ message: { content } }], usage };
  }
  let content = "";
  let reasoning = "";
  let usage: Completion["usage"];
  for (const line of t.split(/\r?\n/)) {
    const l = line.trim();
    if (!l.startsWith("data:")) continue;
    const payload = l.slice(5).trim();
    if (!payload || payload === "[DONE]") continue;
    try {
      const c = JSON.parse(payload);
      const ch = c?.choices?.[0];
      if (typeof ch?.delta?.reasoning_content === "string") reasoning += ch.delta.reasoning_content;
      content += textOf(ch?.delta?.content ?? ch?.message?.content ?? (c?.type === "content_block_delta" ? c?.delta?.text : ""));
      if (c?.usage) usage = { prompt_tokens: c.usage.prompt_tokens ?? c.usage.input_tokens ?? usage?.prompt_tokens, completion_tokens: c.usage.completion_tokens ?? c.usage.output_tokens, cost: c.usage.cost };
    } catch { /* ignore keep-alive / partial lines */ }
  }
  if (!content.trim() && reasoning.includes("{")) content = reasoning.slice(reasoning.indexOf("{"));
  return { choices: [{ message: { content } }], usage };
}

/** Tries each route in order (primary, then fallbacks) until one succeeds. */
export async function chatWithFallback(
  routes: string[],
  messages: Parameters<typeof chat>[1],
  opts?: Parameters<typeof chat>[2],
): Promise<ChatResult> {
  const errors: string[] = [];
  await loadPlatformConfig();
  for (const r of routes) {
    // Skip fallbacks whose provider has no key instead of masking the real error.
    const { provider } = parseRoute(r);
    if (!secret(PROVIDERS[provider].keyEnv)) { errors.push(`${r}: belum dikonfigurasi`); continue; }
    try {
      return await chat(r, messages, opts);
    } catch (e) {
      errors.push((e as Error).message);
    }
  }
  throw new Error(errors.join(" | ").slice(0, 1500) || "no AI route available");
}

export async function embed(texts: string[]): Promise<number[][]> {
  await loadPlatformConfig();
  const route = setting("AI_ROUTE_EMBEDDING") ?? "apimart:text-embedding-3-small";
  const { provider, model } = parseRoute(route);
  const { baseUrl, key } = await providerAuth(provider);
  const res = await fetch(`${baseUrl}/embeddings`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
    body: JSON.stringify({ model, input: texts }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) throw new Error(`embed ${route} HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  return (data.data as { index: number; embedding: number[] }[])
    .sort((a, b) => a.index - b.index)
    .map((d) => d.embedding);
}

/**
 * Resolve the route chain for an agent: tenant override > platform default (Pusat Kendali, then env)
 * > code default, then fallbacks. Call loadPlatformConfig() before this in the same request.
 */
export function routesFor(agent: string, tier: "writer" | "fast", tenantAi: { default?: string; agents?: Record<string, string> } = {}): string[] {
  const global = tier === "writer"
    ? setting("AI_ROUTE_WRITER") ?? "apimart:claude-sonnet-5-5"
    : setting("AI_ROUTE_FAST") ?? "apimart:gemini-3.8-flash";
  const primary = tenantAi.agents?.[agent] ?? tenantAi.default ?? global;
  const fallbacks = (setting("AI_FALLBACK_ROUTES") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return [primary, ...fallbacks.filter((f) => f !== primary)];
}
