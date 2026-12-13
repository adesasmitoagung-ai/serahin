import "server-only";
import { num } from "@/lib/research/types";
import type { DetectedVideo } from "./detect";
import { videoKey } from "./keys";

/**
 * Get what the model needs for one link: the post's public metadata and the video itself.
 *
 * - YouTube: free metadata (oEmbed); the model watches the video straight from its YouTube URL.
 *   If the gateway refuses YouTube URLs, `downloadYouTube` fetches a small 240p copy through Apify.
 * - TikTok / Instagram: one Apify actor run returns the caption, numbers and a downloadable MP4,
 *   which we send to the model inline. Instagram sometimes splits audio into its own file: both go.
 *
 * Costs are Apify list prices (FREE tier) so the owner sees a real number per analysis.
 */
export type VideoSource = {
  platform: DetectedVideo["platform"];
  url: string;
  title: string;
  caption: string;
  author: string;
  authorFollowers: number | null;
  durationS: number | null;
  views: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  postedAt: string | null;
  hashtags: string[];
};

export type InlinePart = { mimeType: string; data: Buffer };
export type Media =
  | { kind: "youtube_url"; url: string }
  | { kind: "inline"; parts: InlinePart[] }
  /** Too big to send inline: the model fetches the file from this public URL itself. */
  | { kind: "file_url"; url: string; mimeType: string };

export type Fetched = { source: VideoSource; media: Media; costUsd: number };

export class FinalError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FinalError";
  }
}

const ACTOR_TIKTOK = process.env.APIFY_ACTOR_TIKTOK ?? "clockworks~tiktok-scraper";
const ACTOR_INSTAGRAM_POST = process.env.APIFY_ACTOR_INSTAGRAM_POST ?? "apify~instagram-scraper";
const ACTOR_YOUTUBE_DL = process.env.APIFY_ACTOR_YOUTUBE_DL ?? "streamers~youtube-video-downloader";
/** Apify FREE-tier list prices in USD (Dec 2026). Override when the plan changes. */
const PRICE = {
  tiktok: Number(process.env.APIFY_PRICE_TIKTOK_POST ?? 0.006), // result 0.0037 + video download 0.0013 + start 0.001
  instagram: Number(process.env.APIFY_PRICE_INSTAGRAM_POST ?? 0.0027),
  youtubeMb: Number(process.env.APIFY_PRICE_YOUTUBE_MB ?? 0.006),
};
/** Inline video limit. The gateway caps a Gemini request near 20 MB and base64 adds a third. */
export const MAX_INLINE_BYTES = Number(process.env.VIDEO_ANALYSIS_MAX_MB ?? 14) * 1024 * 1024;

type R = Record<string, unknown>;
const pick = (o: R, ...keys: string[]) => {
  for (const k of keys) {
    const v = k.split(".").reduce<unknown>((a, p) => (a && typeof a === "object" ? (a as R)[p] : undefined), o);
    if (v !== undefined && v !== null && v !== "") return v;
  }
  return undefined;
};
const numOrNull = (v: unknown) => (v === undefined || v === null || v === "" ? null : num(v));
const str = (v: unknown) => (v === undefined || v === null ? "" : String(v));

async function apifyToken(): Promise<string> {
  const token = await videoKey("APIFY_TOKEN");
  if (!token) throw new FinalError("Token Apify belum diisi di Kunci Provider, jadi video TikTok/Instagram belum bisa diunduh. Link YouTube tetap bisa.");
  return token;
}

/** One synchronous actor run (same call as research/apify.ts, with the key from Kunci Provider). */
async function runActor(actorId: string, input: Record<string, unknown>, opts: { maxItems: number; maxChargeUsd: number }): Promise<R[]> {
  const token = await apifyToken();
  const qs = new URLSearchParams({ timeout: "240", maxItems: String(opts.maxItems), maxTotalChargeUsd: opts.maxChargeUsd.toFixed(2), clean: "true" });
  const res = await fetch(`${process.env.APIFY_BASE_URL ?? "https://api.apify.com/v2"}/acts/${actorId}/run-sync-get-dataset-items?${qs}`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
    body: JSON.stringify(input),
    signal: AbortSignal.timeout(250_000),
  });
  if (!res.ok) throw new Error(`Apify ${actorId} HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  return Array.isArray(data) ? data.slice(0, opts.maxItems) : [];
}

/** Download with a hard size cap. Returns null when the file is bigger than the cap. */
export async function downloadCapped(url: string, cap = MAX_INLINE_BYTES): Promise<{ data: Buffer; mimeType: string } | null> {
  const headers: Record<string, string> = { "user-agent": "Mozilla/5.0 (serahin video analysis)" };
  // Apify storage links need our token; never send it anywhere else.
  if (new URL(url).hostname === "api.apify.com") {
    const token = await videoKey("APIFY_TOKEN");
    if (token) headers.authorization = `Bearer ${token}`;
  }
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(120_000) });
  if (!res.ok || !res.body) throw new Error(`Unduh video HTTP ${res.status}`);
  const declared = Number(res.headers.get("content-length") ?? 0);
  if (declared > cap) {
    await res.body.cancel();
    return null;
  }
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > cap) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const type = (res.headers.get("content-type") ?? "").split(";")[0].trim();
  return { data: Buffer.concat(chunks), mimeType: type.startsWith("video/") || type.startsWith("audio/") ? type : "video/mp4" };
}

function emptySource(v: DetectedVideo): VideoSource {
  return {
    platform: v.platform, url: v.url, title: "", caption: "", author: "", authorFollowers: null, durationS: null,
    views: null, likes: null, comments: null, shares: null, postedAt: null, hashtags: [],
  };
}

// ------------------------------------------------------------------ YouTube
async function fetchYouTube(v: DetectedVideo): Promise<Fetched> {
  const source = emptySource(v);
  try {
    const r = await fetch(`https://www.youtube.com/oembed?${new URLSearchParams({ url: v.url, format: "json" })}`, { signal: AbortSignal.timeout(15_000) });
    if (r.status === 401 || r.status === 403 || r.status === 404) throw new FinalError("Video YouTube ini privat, dihapus, atau tidak boleh disematkan.");
    if (r.ok) {
      const j = (await r.json()) as R;
      source.title = str(j.title);
      source.author = str(j.author_name);
    }
  } catch (e) {
    if (e instanceof FinalError) throw e;
    // Metadata is a bonus; the model still watches the video.
  }
  return { source, media: { kind: "youtube_url", url: v.url }, costUsd: 0 };
}

/** Fallback when the gateway will not read YouTube URLs: a 240p copy through Apify, sent inline. */
export async function downloadYouTube(v: DetectedVideo): Promise<{ media: Media; costUsd: number }> {
  const items = await runActor(ACTOR_YOUTUBE_DL, {
    videos: [{ url: v.url }], storeInKVStore: true, preferredQuality: "240p", preferredFormat: "mp4",
  }, { maxItems: 1, maxChargeUsd: 0.2 });
  const fileUrl = str(items[0]?.downloadedFileUrl);
  if (!fileUrl) throw new Error(`Unduhan YouTube gagal${items[0]?.error ? `: ${str(items[0].error)}` : ""}`);
  const file = await downloadCapped(fileUrl);
  if (!file) throw new FinalError("Video YouTube ini terlalu panjang untuk dianalisa lewat unduhan (lebih dari ±14 MB di 240p).");
  return { media: { kind: "inline", parts: [file] }, costUsd: (file.data.byteLength / 1024 / 1024) * PRICE.youtubeMb };
}

// ------------------------------------------------------------------ TikTok
async function fetchTikTok(v: DetectedVideo): Promise<Fetched> {
  const items = await runActor(ACTOR_TIKTOK, {
    postURLs: [v.url], resultsPerPage: 1, shouldDownloadVideos: true, shouldDownloadCovers: false,
    downloadSubtitlesOptions: "NEVER_DOWNLOAD_SUBTITLES",
  }, { maxItems: 1, maxChargeUsd: 0.05 });
  const o = items[0];
  if (!o || o.error) throw new FinalError(`TikTok tidak bisa dibaca${o?.error ? `: ${str(o.error)}` : " (privat, dihapus, atau link salah)"}.`);
  if (o.isSlideshow) throw new FinalError("Post TikTok ini slideshow foto, bukan video.");
  const source: VideoSource = {
    ...emptySource(v),
    url: str(pick(o, "webVideoUrl")) || v.url,
    caption: str(pick(o, "text")),
    author: str(pick(o, "authorMeta.name", "authorMeta.nickName")),
    authorFollowers: numOrNull(pick(o, "authorMeta.fans")),
    durationS: numOrNull(pick(o, "videoMeta.duration")),
    views: numOrNull(pick(o, "playCount")),
    likes: numOrNull(pick(o, "diggCount")),
    comments: numOrNull(pick(o, "commentCount")),
    shares: numOrNull(pick(o, "shareCount")),
    postedAt: (pick(o, "createTimeISO") as string) ?? null,
    hashtags: ((o.hashtags as R[] | undefined) ?? []).map((h) => str(h.name)).filter(Boolean).slice(0, 20),
  };
  const urls = [...((o.mediaUrls as string[] | undefined) ?? []), str(pick(o, "videoMeta.downloadAddr"))].filter(Boolean);
  for (const u of urls) {
    try {
      const file = await downloadCapped(u);
      if (file) return { source, media: { kind: "inline", parts: [file] }, costUsd: PRICE.tiktok };
      if (!u.includes("api.apify.com")) return { source, media: { kind: "file_url", url: u, mimeType: "video/mp4" }, costUsd: PRICE.tiktok };
    } catch {
      // try the next link
    }
  }
  throw new Error("Video TikTok tidak berhasil diunduh");
}

// ------------------------------------------------------------------ Instagram
async function fetchInstagram(v: DetectedVideo): Promise<Fetched> {
  const items = await runActor(ACTOR_INSTAGRAM_POST, {
    directUrls: [v.url], resultsType: "posts", resultsLimit: 1, addParentData: false,
  }, { maxItems: 1, maxChargeUsd: 0.05 });
  const o = items[0];
  if (!o || o.error) throw new FinalError(`Instagram tidak bisa dibaca${o?.errorDescription ? `: ${str(o.errorDescription)}` : " (akun privat, post dihapus, atau link salah)"}.`);
  const videoUrl = str(pick(o, "videoUrl"));
  if (!videoUrl) throw new FinalError("Post Instagram ini tidak berisi video.");
  const source: VideoSource = {
    ...emptySource(v),
    url: str(pick(o, "url")) || v.url,
    caption: str(pick(o, "caption")),
    author: str(pick(o, "ownerUsername")),
    durationS: numOrNull(pick(o, "videoDuration")),
    views: numOrNull(pick(o, "videoPlayCount", "igPlayCount")),
    likes: numOrNull(pick(o, "likesCount")),
    comments: numOrNull(pick(o, "commentsCount")),
    shares: numOrNull(pick(o, "sharesCount")),
    postedAt: (pick(o, "timestamp") as string) ?? null,
    hashtags: ((o.hashtags as string[] | undefined) ?? []).slice(0, 20),
  };
  const video = await downloadCapped(videoUrl);
  if (!video) return { source, media: { kind: "file_url", url: videoUrl, mimeType: "video/mp4" }, costUsd: PRICE.instagram };
  const parts: InlinePart[] = [video];
  const audioUrl = str(pick(o, "audioUrl"));
  if (audioUrl) {
    const audio = await downloadCapped(audioUrl, Math.max(0, MAX_INLINE_BYTES - video.data.byteLength)).catch(() => null);
    if (audio) parts.push({ data: audio.data, mimeType: audio.mimeType.startsWith("audio/") ? audio.mimeType : "audio/mp4" });
  }
  return { source, media: { kind: "inline", parts }, costUsd: PRICE.instagram };
}

export async function fetchVideo(v: DetectedVideo): Promise<Fetched> {
  if (v.platform === "youtube") return fetchYouTube(v);
  if (v.platform === "tiktok") return fetchTikTok(v);
  return fetchInstagram(v);
}
