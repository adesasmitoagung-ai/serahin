import type { VideoItem } from "./types";

/**
 * Outlier score: how far a video beat its own account (views / followers), blended with
 * how far it beat the batch median, plus engagement. Finds formats that work, not just big accounts.
 */
export function rankOutliers(items: VideoItem[], top: number): (VideoItem & { score: number; vsMedian: number; engagement: number })[] {
  const seen = new Set<string>();
  const uniq = items.filter((i) => i.url && !seen.has(i.url) && seen.add(i.url) && i.views > 0);
  const sorted = [...uniq].map((i) => i.views).sort((a, b) => a - b);
  const median = sorted.length ? sorted[Math.floor(sorted.length / 2)] : 1;
  return uniq
    .map((i) => {
      const vsMedian = i.views / Math.max(median, 1);
      const vsAccount = i.authorFollowers ? i.views / i.authorFollowers : vsMedian;
      const engagement = (i.likes + 2 * i.comments + 3 * i.shares) / Math.max(i.views, 1);
      const score = Math.log10(1 + vsAccount) * 0.6 + Math.log10(1 + vsMedian) * 0.3 + Math.min(engagement, 0.3) * 0.1 * 10;
      return { ...i, score: Math.round(score * 1000) / 1000, vsMedian: Math.round(vsMedian * 10) / 10, engagement: Math.round(engagement * 1000) / 1000 };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, top);
}
