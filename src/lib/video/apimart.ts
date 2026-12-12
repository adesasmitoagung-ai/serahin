import "server-only";

/**
 * Text-to-video through APIMart (the same gateway and key as our text models).
 * Default model Veo 3.1 Lite: fixed 8-second clips, about $0.30 per 720p clip.
 * Async: create a task -> poll /tasks/{id} -> copy the file to our storage
 * (APIMart result links expire, so we never keep their URL as the final one).
 */
const BASE = process.env.APIMART_BASE_URL ?? "https://api.apimart.ai/v1";
export const APIMART_VIDEO_DEFAULT_MODEL = process.env.APIMART_VIDEO_MODEL ?? "veo3.1-lite";

function key(): string {
  const k = process.env.APIMART_API_KEY;
  if (!k) throw new Error("APIMART_API_KEY belum diisi di Vercel.");
  return k;
}

export type TextVideoInput = {
  prompt: string;
  model?: string;
  aspectRatio?: "9:16" | "16:9";
  resolution?: "720p" | "1080p";
};

export async function createTextVideo(input: TextVideoInput): Promise<{ taskId: string; model: string }> {
  const model = input.model ?? APIMART_VIDEO_DEFAULT_MODEL;
  const res = await fetch(`${BASE}/videos/generations`, {
    method: "POST",
    headers: { authorization: `Bearer ${key()}`, "content-type": "application/json" },
    body: JSON.stringify({
      model,
      prompt: input.prompt.slice(0, 4000),
      duration: 8, // Veo 3.1 clips are fixed at 8 seconds
      aspect_ratio: input.aspectRatio ?? "9:16",
      resolution: input.resolution ?? "720p",
    }),
    signal: AbortSignal.timeout(60_000),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || (body?.code && body.code !== 200)) {
    throw new Error(`APIMart video ${res.status}: ${JSON.stringify(body?.error ?? body).slice(0, 300)}`);
  }
  const first = Array.isArray(body?.data) ? body.data[0] : body?.data;
  const taskId = first?.task_id ?? first?.id;
  if (!taskId) throw new Error(`APIMart video: tidak ada task_id (${JSON.stringify(body).slice(0, 200)})`);
  return { taskId: String(taskId), model };
}

export type TextVideoStatus = {
  status: "pending" | "ready" | "failed";
  url?: string;
  error?: string;
  costUsd?: number;
};

export async function getTextVideo(taskId: string): Promise<TextVideoStatus> {
  const res = await fetch(`${BASE}/tasks/${encodeURIComponent(taskId)}?language=en`, {
    headers: { authorization: `Bearer ${key()}` },
    signal: AbortSignal.timeout(30_000),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`APIMart task ${res.status}: ${JSON.stringify(body?.error ?? body).slice(0, 300)}`);
  return normalizeTask(body?.data ?? body);
}

export function normalizeTask(d: Record<string, unknown>): TextVideoStatus {
  const s = String(d?.status ?? "").toLowerCase();
  const costUsd = typeof d?.cost === "number" ? d.cost : undefined;
  if (s === "completed") {
    const videos = ((d?.result ?? {}) as { videos?: unknown[] }).videos ?? [];
    const v = videos[0] as { url?: string | string[] } | string | undefined;
    const raw = typeof v === "string" ? v : Array.isArray(v?.url) ? v?.url[0] : v?.url;
    return { status: "ready", url: raw && /^https:\/\//.test(raw) ? raw : undefined, costUsd };
  }
  if (s === "failed" || s === "cancelled") {
    const e = d?.error as { message?: string } | undefined;
    return { status: "failed", error: e?.message ?? s, costUsd };
  }
  return { status: "pending" };
}
