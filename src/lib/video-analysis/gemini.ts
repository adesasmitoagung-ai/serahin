import "server-only";
import type { Media } from "./fetch";
import { videoKey } from "./keys";

/**
 * Gemini's native generateContent through APIMart (same key as every other AI call).
 * The OpenAI-style chat endpoint can't take video, the native one can: inline bytes or a URL.
 */
const BASE = (process.env.APIMART_GEMINI_BASE_URL ?? "https://api.apimart.ai/v1beta").replace(/\/$/, "");
export const VIDEO_MODEL = process.env.VIDEO_ANALYSIS_MODEL ?? "gemini-3.8-flash";
export const videoRoute = () => `apimart:${VIDEO_MODEL}`;

/** USD per 1M tokens for the video model, from MODEL_PRICES_JSON; Gemini Flash list price otherwise. */
function price(): [number, number] {
  try {
    const p = JSON.parse(process.env.MODEL_PRICES_JSON ?? "{}") as Record<string, [number, number]>;
    return p[videoRoute()] ?? [0.3, 2.5];
  } catch {
    return [0.3, 2.5];
  }
}

export class GatewayRefusedUrl extends Error {}

export type GeminiResult = { text: string; inputTokens: number; outputTokens: number; costUsd: number };

type Part = { text: string } | { inlineData: { mimeType: string; data: string } } | { fileData: { mimeType: string; fileUri: string } };

function mediaParts(media: Media): Part[] {
  if (media.kind === "youtube_url") return [{ fileData: { mimeType: "video/*", fileUri: media.url } }];
  if (media.kind === "file_url") return [{ fileData: { mimeType: media.mimeType, fileUri: media.url } }];
  return media.parts.map((p) => ({ inlineData: { mimeType: p.mimeType, data: p.data.toString("base64") } }));
}

export async function analyzeVideo(media: Media, system: string, prompt: string): Promise<GeminiResult> {
  const key = await videoKey("APIMART_API_KEY");
  if (!key) throw new Error("Key APIMart belum diisi di Kunci Provider");
  const call = (lowRes: boolean) =>
    fetch(`${BASE}/models/${encodeURIComponent(VIDEO_MODEL)}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [...mediaParts(media), { text: prompt }] }],
        generationConfig: {
          temperature: 0.4,
          maxOutputTokens: 8192,
          responseMimeType: "application/json",
          // Low resolution cuts video tokens about 3x; plenty for reading a reel's message.
          ...(lowRes ? { mediaResolution: "MEDIA_RESOLUTION_LOW" } : {}),
        },
      }),
      signal: AbortSignal.timeout(200_000),
    });

  let res = await call(true);
  let body = await res.text();
  // Some gateways reject mediaResolution: retry once without it.
  if (res.status === 400 && /mediaResolution|media_resolution/i.test(body)) {
    res = await call(false);
    body = await res.text();
  }
  if (!res.ok) {
    if (media.kind === "youtube_url" && res.status >= 400 && res.status < 500) throw new GatewayRefusedUrl(body.slice(0, 300));
    throw new Error(`Gemini HTTP ${res.status}: ${body.slice(0, 300)}`);
  }
  const j = JSON.parse(body) as {
    candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[];
    usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number };
    promptFeedback?: { blockReason?: string };
  };
  if (j.promptFeedback?.blockReason) throw new Error(`Video ditolak model: ${j.promptFeedback.blockReason}`);
  const text = (j.candidates?.[0]?.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? "").join("");
  if (!text.trim()) throw new Error(`Model tidak memberi jawaban (${j.candidates?.[0]?.finishReason ?? "kosong"})`);
  const inputTokens = j.usageMetadata?.promptTokenCount ?? 0;
  // Thinking tokens are billed as output.
  const outputTokens = (j.usageMetadata?.candidatesTokenCount ?? 0) + (j.usageMetadata?.thoughtsTokenCount ?? 0);
  const [pin, pout] = price();
  return { text, inputTokens, outputTokens, costUsd: (inputTokens * pin + outputTokens * pout) / 1e6 };
}
