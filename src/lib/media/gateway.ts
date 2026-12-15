import "server-only";

import { env } from "@/lib/env";
import { getSecret, setting } from "@/lib/secrets";

/**
 * Image (and later video) generation through the APIMart gateway: same key as the text models.
 * Async: submit returns a task id, GET /tasks/{id} returns status and result URLs (valid ~24 h).
 */
const BASE = process.env.APIMART_BASE_URL ?? "https://api.apimart.ai/v1";
/** Platform default from Pusat Kendali, then env MEDIA_IMAGE_MODEL. Read after loadPlatformConfig(). */
export const imageModel = () => setting("MEDIA_IMAGE_MODEL") ?? "gemini-nano-banana-3";
/** USD per image at the default resolution, for cost tracking (override with MEDIA_IMAGE_USD). */
export const IMAGE_USD = Number(process.env.MEDIA_IMAGE_USD ?? 0.0175);

async function key() {
  const k = await getSecret("APIMART_API_KEY");
  if (!k) throw new Error("Key APIMart belum diisi di Pusat Kendali serahin.");
  return k;
}

export type Aspect = "1:1" | "4:5" | "9:16" | "16:9";

/** Nama field gambar referensi di API gambar (bisa diganti env tanpa ubah kode bila gateway memakai nama lain). */
const REF_FIELD = process.env.MEDIA_IMAGE_REF_FIELD ?? "image_urls";

/** refs: URL HTTPS sementara (signed) ke foto referensi milik tenant; kosong = gambar dari teks saja. */
export async function submitImage(prompt: string, aspect: Aspect, refs: string[] = []): Promise<string> {
  const res = await fetch(`${BASE}/images/generations`, {
    method: "POST",
    headers: { authorization: `Bearer ${await key()}`, "content-type": "application/json" },
    body: JSON.stringify({
      model: imageModel(), prompt: prompt.slice(0, 3800), size: aspect, resolution: "2K", n: 1,
      ...(refs.length ? { [REF_FIELD]: refs.slice(0, 4) } : {}),
    }),
    signal: AbortSignal.timeout(60_000),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Gambar ${res.status}: ${JSON.stringify(body).slice(0, 300)}`);
  const id = taskId(body);
  if (!id) throw new Error(`Gambar: task id tidak ada (${JSON.stringify(body).slice(0, 200)})`);
  return id;
}

export function taskId(body: unknown): string | null {
  const b = body as { data?: unknown; task_id?: string; id?: string };
  const d = Array.isArray(b?.data) ? b.data[0] : b?.data;
  const v = (d as { task_id?: string; id?: string } | undefined);
  return v?.task_id ?? v?.id ?? b?.task_id ?? b?.id ?? null;
}

export type TaskResult = { status: "pending" | "ready" | "failed"; urls: string[]; expiresAt?: string; error?: string; costUsd?: number };

export async function getTask(id: string): Promise<TaskResult> {
  const res = await fetch(`${BASE}/tasks/${encodeURIComponent(id)}`, {
    headers: { authorization: `Bearer ${await key()}` },
    signal: AbortSignal.timeout(30_000),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Task ${res.status}: ${JSON.stringify(body).slice(0, 300)}`);
  return normalizeTask(body);
}

/** Tolerant to the shapes the gateway uses for images and videos. */
export function normalizeTask(body: unknown): TaskResult {
  const d = ((body as { data?: unknown })?.data ?? body) as Record<string, unknown>;
  const s = String(d?.status ?? "").toLowerCase();
  const result = (d?.result ?? {}) as Record<string, unknown>;
  const urls: string[] = [];
  let expiresAt: string | undefined;
  for (const group of [result.images, result.videos, d?.images, d?.videos]) {
    if (!Array.isArray(group)) continue;
    for (const g of group) {
      if (typeof g === "string") urls.push(g);
      else if (g && typeof g === "object") {
        const u = (g as { url?: unknown }).url;
        if (Array.isArray(u)) urls.push(...u.filter((x): x is string => typeof x === "string"));
        else if (typeof u === "string") urls.push(u);
        const e = (g as { expires_at?: unknown }).expires_at;
        if (e != null) expiresAt = typeof e === "number" ? new Date(e * (e < 1e12 ? 1000 : 1)).toISOString() : String(e);
      }
    }
  }
  const costUsd = typeof d?.cost === "number" ? d.cost : undefined;
  if (["completed", "succeeded", "success", "done"].includes(s) && urls.length) return { status: "ready", urls, expiresAt, costUsd };
  if (["failed", "error", "cancelled", "canceled"].includes(s)) {
    return { status: "failed", urls, error: JSON.stringify(d?.error ?? d?.fail_reason ?? d?.message ?? s).slice(0, 300) };
  }
  return { status: "pending", urls };
}

export const usdToIdr = (usd: number) => Math.round(usd * env.usdIdr());
