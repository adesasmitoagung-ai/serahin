import "server-only";
import { createHash } from "node:crypto";
import type { Tx } from "@/lib/db/agent";
import { employeeIdForRun } from "@/lib/workforce/catalog";
import { env } from "@/lib/env";
import { ACTORS, EST_USD_PER_1K, apifyConfigured, inputs, normalizeComment, normalizeInstagram, normalizeTikTok, runActor } from "./apify";
import { searchShorts, youtubeConfigured } from "./youtube";
import type { CommentItem, ResearchConfig, VideoItem } from "./types";

type SourceKey = keyof typeof ACTORS | "youtube_shorts";

/** Month-to-date research spend for the scoped tenant, in IDR. */
export async function researchSpendIdr(tx: Tx): Promise<number> {
  const [r] = await tx`
    select coalesce(sum(cost_idr), 0)::float as idr from public.agent_runs
    where agent like 'research:%' and created_at >= date_trunc('month', now() at time zone 'Asia/Jakarta')`;
  return r.idr as number;
}

/**
 * Run one research source with cache + budget guard + cost log.
 * Returns cached items when fresh (no cost). Throws when the monthly budget is exhausted.
 */
async function cachedRun<T>(
  tx: Tx, jobId: string, cfg: ResearchConfig, source: SourceKey, queryKey: string,
  fetcher: (maxChargeUsd: number) => Promise<{ items: T[]; estUsd: number }>,
): Promise<T[]> {
  const key = createHash("sha1").update(queryKey).digest("hex").slice(0, 16);
  const [hit] = await tx`
    select items from public.research_cache
    where source = ${source} and query_key = ${key} and fetched_at > now() - make_interval(hours => ${cfg.cache_hours})`;
  if (hit) return hit.items as T[];

  const spent = await researchSpendIdr(tx);
  const remainingUsd = (cfg.monthly_budget_idr - spent) / env.usdIdr();
  if (remainingUsd <= 0.05) throw new Error(`Budget riset bulan ini habis (Rp${Math.round(spent).toLocaleString("id-ID")} dari Rp${cfg.monthly_budget_idr.toLocaleString("id-ID")}).`);

  const started = Date.now();
  const { items, estUsd } = await fetcher(Math.min(remainingUsd, 2)); // never more than $2 per single run
  const costIdr = Math.round(estUsd * env.usdIdr());
  await tx`
    insert into public.research_cache (tenant_id, source, query_key, items, item_count, cost_usd)
    values (app.current_tenant(), ${source}, ${key}, ${tx.json(items as never)}, ${items.length}, ${estUsd})
    on conflict (tenant_id, source, query_key) do update
      set items = excluded.items, item_count = excluded.item_count, cost_usd = excluded.cost_usd, fetched_at = now()`;
  await tx`
    insert into public.agent_runs (tenant_id, job_id, agent, employee_id, model, input_tokens, output_tokens, cost_usd, cost_idr, duration_ms, ok)
    values (app.current_tenant(), ${jobId}, ${"research:" + source}, ${employeeIdForRun("research:" + source)}, ${source === "youtube_shorts" ? "youtube-data-api" : ACTORS[source as keyof typeof ACTORS]},
            0, ${items.length}, ${estUsd}, ${costIdr}, ${Date.now() - started}, true)`;
  return items;
}

const est = (source: keyof typeof ACTORS, n: number) => (n / 1000) * EST_USD_PER_1K[source];

export async function harvestVideos(tx: Tx, jobId: string, cfg: ResearchConfig): Promise<{ items: VideoItem[]; skipped: string[] }> {
  const per = Math.max(5, Math.min(cfg.max_items_per_query, 100));
  const out: VideoItem[] = [];
  const skipped: string[] = [];
  const tags = cfg.hashtags.slice(0, 6);
  const kws = cfg.keywords.slice(0, 6);

  if (cfg.platforms.includes("tiktok")) {
    if (!(await apifyConfigured())) skipped.push("tiktok (token Apify belum diisi di Pusat Kendali)");
    else for (const q of [...tags.map((h) => ({ h })), ...kws.map((k) => ({ k }))]) {
      const items = await cachedRun(tx, jobId, cfg, "tiktok_search", JSON.stringify(q), async (cap) => {
        const raw = await runActor(ACTORS.tiktok_search, inputs.tiktok_search({ hashtags: "h" in q ? [q.h!] : [], keywords: "k" in q ? [q.k!] : [], perQuery: per, region: cfg.region }), { maxItems: per, maxChargeUsd: cap });
        return { items: raw.map(normalizeTikTok).filter(Boolean) as VideoItem[], estUsd: est("tiktok_search", raw.length) };
      });
      out.push(...items);
    }
  }
  if (cfg.platforms.includes("instagram")) {
    if (!(await apifyConfigured())) skipped.push("instagram (token Apify belum diisi di Pusat Kendali)");
    else for (const h of tags) {
      const items = await cachedRun(tx, jobId, cfg, "instagram_hashtag", h, async (cap) => {
        const raw = await runActor(ACTORS.instagram_hashtag, inputs.instagram_hashtag({ hashtags: [h], perQuery: per }), { maxItems: per, maxChargeUsd: cap });
        return { items: raw.map(normalizeInstagram).filter(Boolean) as VideoItem[], estUsd: est("instagram_hashtag", raw.length) };
      });
      out.push(...items);
    }
  }
  if (cfg.platforms.includes("youtube")) {
    if (!(await youtubeConfigured())) skipped.push("youtube (key YouTube belum diisi di Pusat Kendali)");
    else for (const k of [...kws, ...tags].slice(0, 6)) {
      const items = await cachedRun(tx, jobId, cfg, "youtube_shorts", k, async () => ({ items: await searchShorts(k, { max: per, region: cfg.region }), estUsd: 0 }));
      out.push(...items);
    }
  }
  return { items: out, skipped };
}

export async function harvestComments(tx: Tx, jobId: string, cfg: ResearchConfig, posts: VideoItem[]): Promise<CommentItem[]> {
  if (!(await apifyConfigured())) return [];
  const per = Math.max(10, Math.min(cfg.comments_per_post, 100));
  const out: CommentItem[] = [];
  for (const platform of ["tiktok", "instagram"] as const) {
    const urls = posts.filter((p) => p.platform === platform).slice(0, cfg.comments_from_top).map((p) => p.url);
    if (!urls.length) continue;
    const source = platform === "tiktok" ? "tiktok_comments" : "instagram_comments";
    const max = urls.length * per;
    const items = await cachedRun(tx, jobId, cfg, source, urls.sort().join("|"), async (cap) => {
      const raw = await runActor(ACTORS[source], inputs[source]({ urls, perPost: per }), { maxItems: max, maxChargeUsd: cap });
      return { items: raw.map((r) => normalizeComment(platform, r)).filter(Boolean) as CommentItem[], estUsd: est(source, raw.length) };
    });
    out.push(...items);
  }
  return out;
}
