import "server-only";
import { env } from "@/lib/env";
import { getSecret } from "@/lib/secrets";

/** HeyGen API v3 (v1/v2 reached end of support on 31 Oct 2026). */
const BASE = process.env.HEYGEN_BASE_URL ?? "https://api.heygen.com";

async function heygenKey() {
  const k = await getSecret("HEYGEN_API_KEY");
  if (!k) throw new Error("Key HeyGen belum diisi di Pusat Kendali serahin.");
  return k;
}

export async function createAvatarVideo(input: {
  avatarId: string;
  voiceId?: string | null;
  script: string;
  title: string;
  callbackId: string;
}): Promise<{ videoId: string }> {
  const res = await fetch(`${BASE}/v3/videos`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": await heygenKey(),
      "idempotency-key": `asset-${input.callbackId}`,
    },
    body: JSON.stringify({
      type: "avatar",
      avatar_id: input.avatarId,
      ...(input.voiceId ? { voice_id: input.voiceId } : {}),
      script: input.script,
      title: input.title.slice(0, 120),
      aspect_ratio: "9:16",
      resolution: "1080p",
      caption: { file_format: "srt", style: "default" },
      callback_url: `${env.appUrl()}/api/webhooks/heygen?token=${encodeURIComponent(env.heygenWebhookToken())}`,
      callback_id: input.callbackId,
    }),
    signal: AbortSignal.timeout(60_000),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`HeyGen ${res.status}: ${JSON.stringify(body).slice(0, 300)}`);
  return { videoId: body?.data?.video_id };
}

export type HeygenStatus = { status: "pending" | "ready" | "failed"; videoUrl?: string; subtitleUrl?: string; error?: string };

export async function getVideo(videoId: string): Promise<HeygenStatus> {
  const res = await fetch(`${BASE}/v3/videos/${encodeURIComponent(videoId)}`, {
    headers: { "x-api-key": await heygenKey() },
    signal: AbortSignal.timeout(30_000),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`HeyGen ${res.status}: ${JSON.stringify(body).slice(0, 300)}`);
  return normalizeStatus(body?.data ?? body);
}

export function normalizeStatus(d: Record<string, unknown>): HeygenStatus {
  const s = String(d?.status ?? "").toLowerCase();
  const videoUrl = (d?.video_url ?? d?.url) as string | undefined;
  if (["completed", "success", "done"].includes(s) || (videoUrl && !s)) {
    return { status: "ready", videoUrl, subtitleUrl: d?.subtitle_url as string | undefined };
  }
  if (["failed", "error"].includes(s)) return { status: "failed", error: JSON.stringify(d?.error ?? d?.failure_message ?? s) };
  return { status: "pending" };
}
