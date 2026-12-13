import "server-only";
import { getSecret } from "@/lib/secrets";
import { num, type CommentItem, type VideoItem } from "./types";

/**
 * Apify integration over its HTTP API (not MCP): one synchronous actor run that
 * returns dataset items, hard-capped by maxItems and maxTotalChargeUsd.
 * Actor ids are overridable by env so a better/cheaper actor can be swapped in.
 */
const API = "https://api.apify.com/v2";

export const ACTORS = {
  tiktok_search: process.env.APIFY_ACTOR_TIKTOK ?? "clockworks~tiktok-scraper",
  instagram_hashtag: process.env.APIFY_ACTOR_INSTAGRAM ?? "apify~instagram-hashtag-scraper",
  tiktok_comments: process.env.APIFY_ACTOR_TIKTOK_COMMENTS ?? "clockworks~tiktok-comments-scraper",
  instagram_comments: process.env.APIFY_ACTOR_INSTAGRAM_COMMENTS ?? "apify~instagram-comment-scraper",
} as const;

/** Estimated USD per 1,000 results (Starter plan) for budgeting when Apify does not report cost. */
export const EST_USD_PER_1K: Record<keyof typeof ACTORS, number> = {
  tiktok_search: Number(process.env.APIFY_PRICE_TIKTOK ?? 3),
  instagram_hashtag: Number(process.env.APIFY_PRICE_INSTAGRAM ?? 2.3),
  tiktok_comments: Number(process.env.APIFY_PRICE_TIKTOK_COMMENTS ?? 2.3),
  instagram_comments: Number(process.env.APIFY_PRICE_INSTAGRAM_COMMENTS ?? 2.3),
};

export async function apifyConfigured() {
  return !!(await getSecret("APIFY_TOKEN"));
}

export async function runActor(
  actorId: string,
  input: Record<string, unknown>,
  opts: { maxItems: number; maxChargeUsd: number },
): Promise<Record<string, unknown>[]> {
  const token = await getSecret("APIFY_TOKEN");
  if (!token) throw new Error("Token Apify belum diisi di Pusat Kendali serahin");
  const qs = new URLSearchParams({
    timeout: "280",
    maxItems: String(opts.maxItems),
    maxTotalChargeUsd: opts.maxChargeUsd.toFixed(2),
    clean: "true",
  });
  const res = await fetch(`${process.env.APIFY_BASE_URL ?? API}/acts/${actorId}/run-sync-get-dataset-items?${qs}`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
    body: JSON.stringify(input),
    signal: AbortSignal.timeout(300_000),
  });
  if (!res.ok) throw new Error(`Apify ${actorId} HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  return Array.isArray(data) ? data.slice(0, opts.maxItems) : [];
}

// ------------------------------------------------------------------ input builders
export const inputs = {
  tiktok_search: (q: { hashtags: string[]; keywords: string[]; perQuery: number; region: string }) => ({
    hashtags: q.hashtags.map((h) => h.replace(/^#/, "")),
    searchQueries: q.keywords,
    resultsPerPage: q.perQuery,
    shouldDownloadVideos: false,
    shouldDownloadCovers: false,
    proxyCountryCode: q.region,
  }),
  instagram_hashtag: (q: { hashtags: string[]; perQuery: number }) => ({
    hashtags: q.hashtags.map((h) => h.replace(/^#/, "")),
    resultsType: "reels",
    resultsLimit: q.perQuery,
  }),
  tiktok_comments: (q: { urls: string[]; perPost: number }) => ({ postURLs: q.urls, commentsPerPost: q.perPost }),
  instagram_comments: (q: { urls: string[]; perPost: number }) => ({ directUrls: q.urls, resultsLimit: q.perPost }),
};

// ------------------------------------------------------------------ normalizers (defensive: actor schemas drift)
type R = Record<string, unknown>;
const pick = (o: R, ...keys: string[]) => {
  for (const k of keys) {
    const v = k.split(".").reduce<unknown>((a, p) => (a && typeof a === "object" ? (a as R)[p] : undefined), o);
    if (v !== undefined && v !== null && v !== "") return v;
  }
  return undefined;
};

export function normalizeTikTok(o: R): VideoItem | null {
  const url = String(pick(o, "webVideoUrl", "url", "postUrl") ?? "");
  if (!url) return null;
  return {
    platform: "tiktok", url,
    author: String(pick(o, "authorMeta.name", "authorMeta.nickName", "author") ?? ""),
    authorFollowers: num(pick(o, "authorMeta.fans", "authorMeta.followers")) || null,
    caption: String(pick(o, "text", "desc", "caption") ?? ""),
    views: num(pick(o, "playCount", "stats.playCount")),
    likes: num(pick(o, "diggCount", "stats.diggCount", "likes")),
    comments: num(pick(o, "commentCount", "stats.commentCount")),
    shares: num(pick(o, "shareCount", "stats.shareCount")),
    durationS: num(pick(o, "videoMeta.duration", "duration")) || null,
    postedAt: (pick(o, "createTimeISO", "createTime") as string) ?? null,
  };
}

export function normalizeInstagram(o: R): VideoItem | null {
  const url = String(pick(o, "url", "permalink") ?? "");
  if (!url) return null;
  return {
    platform: "instagram", url,
    author: String(pick(o, "ownerUsername", "owner.username") ?? ""),
    authorFollowers: num(pick(o, "ownerFollowersCount", "owner.followersCount")) || null,
    caption: String(pick(o, "caption", "text") ?? ""),
    views: num(pick(o, "videoPlayCount", "videoViewCount", "playCount")),
    likes: num(pick(o, "likesCount", "likes")),
    comments: num(pick(o, "commentsCount", "comments")),
    shares: num(pick(o, "sharesCount", "reshareCount")),
    durationS: num(pick(o, "videoDuration", "duration")) || null,
    postedAt: (pick(o, "timestamp", "takenAt") as string) ?? null,
  };
}

export function normalizeComment(platform: string, o: R): CommentItem | null {
  const text = String(pick(o, "text", "comment", "content") ?? "").trim();
  if (!text) return null;
  return {
    platform,
    postUrl: String(pick(o, "videoWebUrl", "postUrl", "inputUrl", "url") ?? ""),
    text,
    likes: num(pick(o, "diggCount", "likesCount", "likes")),
  };
}
