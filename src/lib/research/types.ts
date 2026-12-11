/** Normalized short-video record, whatever the source (Apify actor or official API). */
export type VideoItem = {
  platform: "tiktok" | "instagram" | "youtube";
  url: string;
  author: string;
  authorFollowers: number | null;
  caption: string;
  views: number;
  likes: number;
  comments: number;
  shares: number;
  durationS: number | null;
  postedAt: string | null;
};

export type CommentItem = { platform: string; postUrl: string; text: string; likes: number };

export type ResearchConfig = {
  enabled: boolean;
  monthly_budget_idr: number;
  max_items_per_query: number;
  cache_hours: number;
  hashtags: string[];
  keywords: string[];
  platforms: ("tiktok" | "instagram" | "youtube")[];
  comments_from_top: number;
  comments_per_post: number;
  region: string;
};

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : Number(v) || 0);
export { num };
