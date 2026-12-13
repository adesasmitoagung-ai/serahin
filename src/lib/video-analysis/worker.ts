import "server-only";
import { agentSql } from "@/lib/db/agent";
import { env } from "@/lib/env";
import { detectVideo } from "./detect";
import { downloadYouTube, fetchVideo, FinalError, type VideoSource } from "./fetch";
import { analyzeVideo, GatewayRefusedUrl, videoRoute } from "./gemini";
import { buildPrompt, parseAnalysis, SYSTEM, toInsights } from "./prompt";

/**
 * Process queued video analyses (owner console, platform level, no tenant).
 * Runs inside /api/worker after tenant jobs, one video at a time, within the time left.
 */
/** serahin credits a tenant would pay: provider cost x3, Rp100 per credit (blueprint). */
export const creditsFor = (costIdr: number) => Math.max(1, Math.ceil((costIdr * Number(process.env.CREDIT_MARKUP ?? 3)) / Number(process.env.CREDIT_PRICE_IDR ?? 100)));

type Claimed = { id: string; url: string; platform: string; note: string; attempts: number };

export async function runVideoAnalyses(deadlineMs: number): Promise<{ id: string; ok: boolean; error?: string }[]> {
  const sql = agentSql();
  const out: { id: string; ok: boolean; error?: string }[] = [];
  // A video can take 1-3 minutes end to end; only start one when that much time is left.
  while (Date.now() < deadlineMs - 150_000) {
    const rows = await sql<Claimed[]>`select * from app.claim_video_analysis()`;
    const job = rows[0];
    if (!job) break;
    out.push(await processOne(job));
  }
  return out;
}

async function processOne(job: Claimed): Promise<{ id: string; ok: boolean; error?: string }> {
  const sql = agentSql();
  let source: VideoSource | null = null;
  let spentUsd = 0;
  try {
    const v = detectVideo(job.url);
    if (!v) throw new FinalError("Link ini bukan video YouTube, TikTok, atau Instagram.");
    const fetched = await fetchVideo(v);
    source = fetched.source;
    spentUsd += fetched.costUsd;
    let media = fetched.media;
    let route: string = media.kind;

    const prompt = buildPrompt(source, job.note || null);
    let res;
    try {
      res = await analyzeVideo(media, SYSTEM, prompt);
    } catch (e) {
      if (!(e instanceof GatewayRefusedUrl)) throw e;
      // The gateway would not read the YouTube URL: download a small copy and send it inline.
      const dl = await downloadYouTube(v);
      spentUsd += dl.costUsd;
      media = dl.media;
      route = "inline+yt_download";
      res = await analyzeVideo(media, SYSTEM, prompt);
    }
    spentUsd += res.costUsd;
    const analysis = parseAnalysis(res.text);
    const insights = toInsights(analysis);
    const costIdr = Math.round(spentUsd * env.usdIdr());
    await sql`select app.finish_video_analysis(
      ${job.id}::uuid, ${sql.json(source as never)}::jsonb, ${route}, ${videoRoute()}, ${sql.json(analysis as never)}::jsonb, ${sql.json(insights as never)}::jsonb,
      ${res.inputTokens}::int, ${res.outputTokens}::int, ${spentUsd.toFixed(5)}::numeric, ${costIdr}::numeric, ${creditsFor(costIdr)}::int
    )`;
    return { id: job.id, ok: true };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const final = e instanceof FinalError || e instanceof SyntaxError;
    await sql`select app.fail_video_analysis(
      ${job.id}::uuid, ${msg}, ${final}, ${sql.json((source ?? {}) as never)}::jsonb, ${spentUsd.toFixed(5)}::numeric, ${Math.round(spentUsd * env.usdIdr())}::numeric
    )`.catch(() => {});
    return { id: job.id, ok: false, error: msg };
  }
}

