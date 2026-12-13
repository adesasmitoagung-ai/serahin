import "server-only";
import { getSecret, setting } from "@/lib/secrets";

/**
 * Text-to-video through APIMart (same gateway and key as the text and image models).
 * Default Veo 3.1 Lite: fixed 8-second clips, about $0.30 per 720p clip.
 * Submit returns a task id; status and result URLs come from getTask() in @/lib/media/gateway.
 */
const BASE = process.env.APIMART_BASE_URL ?? "https://api.apimart.ai/v1";
/** Platform default from Pusat Kendali, then env APIMART_VIDEO_MODEL. Read after loadPlatformConfig(). */
export const videoModel = () => setting("APIMART_VIDEO_MODEL") ?? "veo3.1-lite";
/** USD per clip when the gateway does not report cost (override with MEDIA_VIDEO_USD). */
export const VIDEO_USD = Number(process.env.MEDIA_VIDEO_USD ?? 0.3);

export async function submitTextVideo(input: { prompt: string; model?: string; resolution?: "720p" | "1080p"; aspectRatio?: "9:16" | "16:9" }) {
  const k = await getSecret("APIMART_API_KEY");
  if (!k) throw new Error("Key APIMart belum diisi di Pusat Kendali serahin.");
  const model = input.model ?? videoModel();
  const res = await fetch(`${BASE}/videos/generations`, {
    method: "POST",
    headers: { authorization: `Bearer ${k}`, "content-type": "application/json" },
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
  if (!res.ok || (typeof body?.code === "number" && body.code !== 200)) {
    throw new Error(`Video ${res.status}: ${JSON.stringify(body?.error ?? body).slice(0, 300)}`);
  }
  const d = Array.isArray(body?.data) ? body.data[0] : body?.data;
  const taskId = d?.task_id ?? d?.id;
  if (!taskId) throw new Error(`Video: task id tidak ada (${JSON.stringify(body).slice(0, 200)})`);
  return { taskId: String(taskId), model };
}
