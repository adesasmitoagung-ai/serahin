import "server-only";
import { getSecret } from "@/lib/secrets";
import { num, type VideoItem } from "./types";

/** Official YouTube Data API v3 (free quota) for Shorts research: no scraping needed. */
const API = process.env.YOUTUBE_BASE_URL ?? "https://www.googleapis.com/youtube/v3";

export async function youtubeConfigured() {
  return !!(await getSecret("YOUTUBE_API_KEY"));
}

export async function searchShorts(query: string, opts: { max: number; region: string; days?: number }): Promise<VideoItem[]> {
  const key = await getSecret("YOUTUBE_API_KEY");
  if (!key) throw new Error("Key YouTube belum diisi di Pusat Kendali serahin");
  const after = new Date(Date.now() - (opts.days ?? 30) * 864e5).toISOString();
  const s = new URLSearchParams({
    part: "snippet", q: `${query} #shorts`, type: "video", videoDuration: "short", order: "viewCount",
    maxResults: String(Math.min(opts.max, 50)), regionCode: opts.region, relevanceLanguage: "id", publishedAfter: after, key,
  });
  const sr = await fetch(`${API}/search?${s}`, { signal: AbortSignal.timeout(30_000) }).then((r) => r.json());
  const ids: string[] = (sr.items ?? []).map((i: { id: { videoId: string } }) => i.id.videoId).filter(Boolean);
  if (!ids.length) return [];
  const vr = await fetch(`${API}/videos?${new URLSearchParams({ part: "snippet,statistics,contentDetails", id: ids.join(","), key })}`).then((r) => r.json());
  const chIds = [...new Set((vr.items ?? []).map((v: { snippet: { channelId: string } }) => v.snippet.channelId))] as string[];
  const cr = chIds.length
    ? await fetch(`${API}/channels?${new URLSearchParams({ part: "statistics", id: chIds.join(","), key })}`).then((r) => r.json())
    : { items: [] };
  const subs = new Map<string, number>((cr.items ?? []).map((c: { id: string; statistics: { subscriberCount?: string } }) => [c.id, num(c.statistics.subscriberCount)]));
  return (vr.items ?? []).map((v: { id: string; snippet: { channelTitle: string; channelId: string; title: string; description: string; publishedAt: string }; statistics: Record<string, string>; contentDetails: { duration: string } }) => {
    const m = v.contentDetails.duration.match(/PT(?:(\d+)M)?(?:(\d+)S)?/);
    return {
      platform: "youtube" as const,
      url: `https://www.youtube.com/shorts/${v.id}`,
      author: v.snippet.channelTitle,
      authorFollowers: subs.get(v.snippet.channelId) || null,
      caption: `${v.snippet.title}\n${v.snippet.description}`.slice(0, 500),
      views: num(v.statistics.viewCount), likes: num(v.statistics.likeCount),
      comments: num(v.statistics.commentCount), shares: 0,
      durationS: m ? num(m[1]) * 60 + num(m[2]) : null,
      postedAt: v.snippet.publishedAt,
    };
  });
}
