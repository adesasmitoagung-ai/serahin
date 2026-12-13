import "server-only";
import { getSecret } from "@/lib/secrets";

/**
 * SnapGen video gateway (https://docs.snapgen.org). Text-to-video models such as
 * Seedance 2.0, billed per output second from a prepaid balance (failed runs are free).
 * Async: create -> poll -> download through /content with the server key.
 * Optional engine: a tenant uses it only when Pusat Kendali sets its video engine to SnapGen;
 * APIMart stays the default. The key comes from Pusat Kendali (Integrasi), then env SNAPGEN_API_KEY.
 */
const BASE = process.env.SNAPGEN_BASE_URL ?? "https://api.snapgen.org/v1";
export const SNAPGEN_DEFAULT_MODEL = process.env.SNAPGEN_VIDEO_MODEL ?? "seedance-2.0-t2v";

/** Seedance 2.0 list price per output second (docs.snapgen.org, Dec 2026). Used for the cost log only. */
export const SNAPGEN_USD_PER_SECOND: Record<string, number> = { "480p": 0.095, "720p": 0.19, "1080p": 0.48 };

export async function snapgenConfigured() {
  return !!(await getSecret("SNAPGEN_API_KEY"));
}

async function key(): Promise<string> {
  const k = await getSecret("SNAPGEN_API_KEY");
  if (!k) throw new Error("Key SnapGen belum diisi di Pusat Kendali serahin (Integrasi).");
  return k;
}

export type SnapgenVideoInput = {
  prompt: string;
  model?: string;
  seconds?: number;              // 4–15
  aspectRatio?: "9:16" | "16:9" | "1:1" | "4:3" | "3:4";
  resolution?: "480p" | "720p" | "1080p";
  audio?: boolean;
};

export async function createTextVideo(input: SnapgenVideoInput): Promise<{ videoId: string; model: string }> {
  const model = input.model ?? SNAPGEN_DEFAULT_MODEL;
  const res = await fetch(`${BASE}/videos`, {
    method: "POST",
    headers: { authorization: `Bearer ${await key()}`, "content-type": "application/json" },
    body: JSON.stringify({
      model,
      prompt: input.prompt.slice(0, 4000),
      seconds: String(Math.max(4, Math.min(15, Math.round(input.seconds ?? 8)))),
      aspect_ratio: input.aspectRatio ?? "9:16",
      resolution: input.resolution ?? "720p",
      generate_audio: input.audio ?? true,
    }),
    signal: AbortSignal.timeout(60_000),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`SnapGen ${res.status}: ${JSON.stringify(body?.error ?? body).slice(0, 300)}`);
  const videoId = body?.id ?? body?.data?.id;
  if (!videoId) throw new Error(`SnapGen: tidak ada id video (${JSON.stringify(body).slice(0, 200)})`);
  return { videoId: String(videoId), model };
}

export type SnapgenStatus = { status: "pending" | "ready" | "failed"; url?: string; error?: string; progress?: number };

export async function getTextVideo(videoId: string, model: string): Promise<SnapgenStatus> {
  const res = await fetch(`${BASE}/videos/${encodeURIComponent(videoId)}?model=${encodeURIComponent(model)}`, {
    headers: { authorization: `Bearer ${await key()}` },
    signal: AbortSignal.timeout(30_000),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`SnapGen ${res.status}: ${JSON.stringify(body?.error ?? body).slice(0, 300)}`);
  return normalizeSnapgen(body?.data ?? body);
}

export function normalizeSnapgen(d: Record<string, unknown>): SnapgenStatus {
  const s = String(d?.status ?? "").toLowerCase();
  const result = (d?.result ?? {}) as { urls?: string[]; url?: string };
  const url = result.urls?.[0] ?? result.url ?? (d?.video_url as string | undefined);
  if (["completed", "succeeded", "success", "done"].includes(s)) return { status: "ready", url };
  if (["failed", "error", "expired", "cancelled"].includes(s)) {
    const e = d?.error as { message?: string } | string | undefined;
    return { status: "failed", error: typeof e === "string" ? e : e?.message ?? s };
  }
  return { status: "pending", progress: typeof d?.progress === "number" ? d.progress : undefined };
}

/** Streams the finished file. Used by /api/media so the key never reaches the browser. */
export async function fetchTextVideoContent(videoId: string, model: string): Promise<Response> {
  return fetch(`${BASE}/videos/${encodeURIComponent(videoId)}/content?model=${encodeURIComponent(model)}`, {
    headers: { authorization: `Bearer ${await key()}` },
    redirect: "follow",
    signal: AbortSignal.timeout(120_000),
  });
}

/** URL and auth header to copy the finished file into tenant storage (server-side only). */
export async function textVideoContentRequest(videoId: string, model: string): Promise<{ url: string; headers: Record<string, string> }> {
  return {
    url: `${BASE}/videos/${encodeURIComponent(videoId)}/content?model=${encodeURIComponent(model)}`,
    headers: { authorization: `Bearer ${await key()}` },
  };
}
