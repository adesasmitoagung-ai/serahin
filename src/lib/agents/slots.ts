/** Turn tenant quotas into the exact list of slots the strategist must fill for one day. */
export type Slot = { format: "video_avatar" | "video_quote" | "carousel" | "image" | "story"; platforms: string[] };

export function dailySlots(quotas: Record<string, unknown>): Slot[] {
  const slots: Slot[] = [];
  const video = (quotas.video ?? {}) as Record<string, number>;
  for (const [platform, n] of Object.entries(video)) {
    for (let i = 0; i < n; i++) slots.push({ format: "video_avatar", platforms: [platform] });
  }
  for (let i = 0; i < Number(quotas.video_quote ?? 0); i++) slots.push({ format: "video_quote", platforms: ["tiktok", "instagram"] });
  for (let i = 0; i < Number(quotas.carousel ?? 0); i++) slots.push({ format: "carousel", platforms: ["instagram", "facebook"] });
  for (let i = 0; i < Number(quotas.image ?? 0); i++) slots.push({ format: "image", platforms: ["instagram", "facebook"] });
  for (let i = 0; i < Number(quotas.story ?? 0); i++) slots.push({ format: "story", platforms: ["instagram", "facebook"] });
  return slots;
}
