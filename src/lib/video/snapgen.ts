import "server-only";
import { getSecret } from "@/lib/secrets";

/**
 * SnapGen (snapgen.ai) video gateway: model Seedance lewat endpoint Seedance V2.
 * Dokumen: https://docs.snapgen.ai/resources/video-generation-seedance-v2 dan /resources/history-apis
 * - Base: https://api.snapgen.ai/uapi/v1, auth header `x-api-key`.
 * - Buat: POST /video-gen/seedance-v2 (multipart/form-data) → { uuid, status: 1, estimated_credit }.
 * - Cek: GET /history/{uuid} → status 1 proses, 2 selesai (generated_video[0].video_url), 3 gagal.
 * - Saldo: GET /account → user_credit.available_credit (gratis, dipakai tes key di Pusat Kendali).
 * Ditagih dalam kredit SnapGen (paket $10 = 1.000 kredit); render gagal tidak ditagih.
 * Mesin opsional: tenant memakainya hanya bila Pusat Kendali mengatur mesin videonya ke SnapGen.
 */
const BASE = process.env.SNAPGEN_BASE_URL ?? "https://api.snapgen.ai/uapi/v1";
/** Paling hemat untuk teks → video tanpa foto acuan: 480p/720p, tanpa `mode`. */
export const SNAPGEN_DEFAULT_MODEL = process.env.SNAPGEN_VIDEO_MODEL ?? "seedance-2.0-mini";
/** USD per kredit SnapGen untuk pencatatan biaya ($10 = 1.000 kredit, harga normal). */
export const SNAPGEN_USD_PER_CREDIT = Number(process.env.SNAPGEN_USD_PER_CREDIT ?? 0.01);

/** seedance-2.0 dan 2.0-fast wajib `mode`; model lain menolak `mode`. */
const NEEDS_MODE = new Set(["seedance-2.0", "seedance-2.0-fast"]);
/** Durasi maksimal per model (detik). */
const MAX_SECONDS = (model: string) => (model.startsWith("seedance-2.5") ? 30 : 15);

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
  seconds?: number;
  aspectRatio?: "9:16" | "16:9" | "1:1" | "4:3" | "3:4";
  resolution?: "480p" | "720p" | "1080p";
  speed?: "slow" | "vip";
  /** URL foto acuan (mis. signed URL Perpustakaan aset tenant). Model 2.0/2.0-fast memakai mode omni. */
  referenceImages?: string[];
};

/** Pesan ramah untuk kode error SnapGen yang sering muncul. */
function explain(status: number, code: string, message: string) {
  if (code === "PREMIUM_PLAN_REQUIRED") return "Akun SnapGen belum berlangganan paket berbayar (Seedance butuh paket berbayar).";
  if (code === "NOT_ENOUGH_CREDIT" || status === 402) return "Kredit SnapGen tidak cukup. Isi ulang kredit di snapgen.ai.";
  if (status === 401 || code === "API_KEY_NOT_FOUND") return "Key SnapGen ditolak. Periksa key di Pusat Kendali (Integrasi).";
  return `${code || status} ${message}`.trim();
}

/** Isi form permintaan (terpisah supaya bisa dites tanpa memanggil SnapGen). */
export function snapgenForm(input: SnapgenVideoInput): FormData {
  const model = input.model ?? SNAPGEN_DEFAULT_MODEL;
  const refs = (input.referenceImages ?? []).filter((u) => /^https:\/\//.test(u)).slice(0, model === "seedance-2.0-mini" ? 2 : 4);
  const form = new FormData();
  form.set("prompt", input.prompt.slice(0, 4000));
  form.set("model", model);
  if (NEEDS_MODE.has(model)) form.set("mode", "omni");
  form.set("speed", input.speed ?? "vip");
  // Mode omni Seedance 2.0 mulai 720p; model lain ikut permintaan (bawaan 720p).
  const resolution = NEEDS_MODE.has(model) && input.resolution === "480p" ? "720p" : input.resolution ?? "720p";
  form.set("resolution", resolution);
  form.set("duration", String(Math.max(4, Math.min(MAX_SECONDS(model), Math.round(input.seconds ?? 8)))));
  form.set("aspect_ratio", input.aspectRatio ?? "9:16");
  for (const u of refs) form.append("reference_images", u);
  return form;
}

export async function createTextVideo(input: SnapgenVideoInput): Promise<{ videoId: string; model: string; estimatedCredit: number; resolution: string }> {
  const form = snapgenForm(input);
  const res = await fetch(`${BASE}/video-gen/seedance-v2`, {
    method: "POST",
    headers: { "x-api-key": await key() },
    body: form,
    signal: AbortSignal.timeout(60_000),
  });
  type Detail = { error_code?: string; error_message?: string };
  const body = (await res.json().catch(() => ({}))) as { uuid?: string; estimated_credit?: number; error_code?: string; message?: string; detail?: Detail | string };
  if (!res.ok) {
    // Error SnapGen: { detail: { error_code, error_message } } (key salah = 404 API_KEY_NOT_FOUND).
    const d = typeof body.detail === "object" ? body.detail : undefined;
    const code = String(d?.error_code ?? body.error_code ?? "");
    const msg = String(d?.error_message ?? body.message ?? (typeof body.detail === "string" ? body.detail : JSON.stringify(body))).slice(0, 240);
    throw new Error(`SnapGen ${res.status}: ${explain(res.status, code, msg)}`);
  }
  if (!body.uuid) throw new Error(`SnapGen: tidak ada uuid video (${JSON.stringify(body).slice(0, 200)})`);
  return { videoId: String(body.uuid), model: String(form.get("model")), estimatedCredit: Number(body.estimated_credit ?? 0), resolution: String(form.get("resolution")) };
}

export type SnapgenStatus = { status: "pending" | "ready" | "failed"; url?: string; error?: string; progress?: number; usedCredit?: number };

async function history(videoId: string): Promise<Record<string, unknown>> {
  const res = await fetch(`${BASE}/history/${encodeURIComponent(videoId)}`, {
    headers: { "x-api-key": await key() },
    cache: "no-store",
    signal: AbortSignal.timeout(30_000),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`SnapGen ${res.status}: ${JSON.stringify(body).slice(0, 300)}`);
  return body as Record<string, unknown>;
}

/** Cukup uuid; argumen model lama diabaikan. */
export async function getTextVideo(videoId: string): Promise<SnapgenStatus> {
  return normalizeSnapgen(await history(videoId));
}

export function normalizeSnapgen(d: Record<string, unknown>): SnapgenStatus {
  const status = Number(d?.status);
  const video = ((d?.generated_video ?? []) as { video_url?: string | null; status?: number | null; error_message?: string | null }[])[0];
  if (status === 2 && video?.video_url) return { status: "ready", url: video.video_url, usedCredit: Number(d?.used_credit ?? 0) };
  if (status === 3 || video?.status === 3) {
    return { status: "failed", error: String(d?.error_message || video?.error_message || d?.error_code || "gagal") };
  }
  return { status: "pending", progress: typeof d?.status_percentage === "number" ? d.status_percentage : undefined };
}

/** Link file video yang sudah jadi. Link CDN SnapGen tidak butuh key, jadi key tidak dikirim ke host lain. */
export async function textVideoContentRequest(videoId: string): Promise<{ url: string; headers: Record<string, string> }> {
  const st = await getTextVideo(videoId);
  if (st.status !== "ready" || !st.url) throw new Error("Video SnapGen belum siap.");
  return { url: st.url, headers: {} };
}

/** Stream file yang sudah jadi. Dipakai /api/media supaya key tidak pernah sampai ke browser. */
export async function fetchTextVideoContent(videoId: string): Promise<Response> {
  const { url } = await textVideoContentRequest(videoId);
  return fetch(url, { redirect: "follow", signal: AbortSignal.timeout(120_000) });
}

/**
 * Cek key gratis: GET /account. Mengembalikan respons dan sisa kredit bila terbaca.
 * Key tidak dikenal dijawab SnapGen dengan 404 API_KEY_NOT_FOUND; diubah jadi 401 supaya terbaca sebagai key ditolak.
 */
export async function snapgenAccount(k: string): Promise<{ res: Response; credits: number | null }> {
  let res = await fetch(`${BASE}/account`, { headers: { "x-api-key": k }, cache: "no-store", signal: AbortSignal.timeout(15_000) });
  if (res.status === 404) {
    const text = await res.text();
    if (text.includes("API_KEY_NOT_FOUND")) res = new Response(text, { status: 401 });
    else res = new Response(text, { status: 404 });
  }
  if (!res.ok) return { res, credits: null };
  const body = (await res.clone().json().catch(() => ({}))) as { user_credit?: { available_credit?: number } };
  return { res, credits: typeof body.user_credit?.available_credit === "number" ? body.user_credit.available_credit : null };
}
