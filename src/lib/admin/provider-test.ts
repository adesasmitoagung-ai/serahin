import "server-only";
import { env } from "@/lib/env";
import type { ProviderKey } from "@/lib/secrets";
import { snapgenAccount } from "@/lib/video/snapgen";

/**
 * Free checks that a provider accepts a key: account or model-list endpoints only, never a
 * generation call, so testing a key costs nothing. The key is read server-side and never echoed.
 */
const CHECKS: Record<ProviderKey, (key: string) => Promise<Response>> = {
  APIMART_API_KEY: (k) => get(`${process.env.APIMART_BASE_URL ?? "https://api.apimart.ai/v1"}/models`, { authorization: `Bearer ${k}` }),
  SUMOPOD_API_KEY: (k) => get(`${process.env.SUMOPOD_BASE_URL ?? "https://ai.sumopod.com/v1"}/models`, { authorization: `Bearer ${k}` }),
  OPENROUTER_API_KEY: (k) => get(`${process.env.OPENROUTER_BASE_URL ?? "https://openrouter.ai/api/v1"}/key`, { authorization: `Bearer ${k}` }),
  APIFY_TOKEN: (k) => get("https://api.apify.com/v2/users/me", { authorization: `Bearer ${k}` }),
  // 1 unit of the free daily quota.
  YOUTUBE_API_KEY: (k) => get(`https://www.googleapis.com/youtube/v3/videos?${new URLSearchParams({ part: "id", id: "jNQXAC9IVRw", key: k })}`),
  HEYGEN_API_KEY: (k) => get(`${process.env.HEYGEN_BASE_URL ?? "https://api.heygen.com"}/v3/users/me`, { "x-api-key": k }),
  // Info akun snapgen.ai (GET /account): panggilan baca, gratis, sekaligus membaca sisa kredit.
  SNAPGEN_API_KEY: async (k) => (await snapgenAccount(k)).res,
  // Daftar suara Bahasa Indonesia: panggilan baca, gratis, tanpa membuat audio.
  GOOGLE_TTS_API_KEY: (k) => get(`${process.env.GOOGLE_TTS_BASE_URL ?? "https://texttospeech.googleapis.com"}/v1/voices?${new URLSearchParams({ languageCode: "id-ID", key: k })}`),
  // Daftar model Gemini: panggilan baca, gratis.
  GEMINI_API_KEY: (k) => get(`${process.env.GEMINI_TTS_BASE_URL ?? "https://generativelanguage.googleapis.com"}/v1beta/models?pageSize=1`, { "x-goog-api-key": k }),
  // Daftar model Qwen: panggilan baca, gratis. Bila region tidak menyediakan daftar model (404), yang diuji formatnya.
  QWEN_API_KEY: async (k) => {
    const res = await get(`${process.env.QWEN_BASE_URL ?? "https://dashscope-intl.aliyuncs.com/compatible-mode/v1"}/models`, { authorization: `Bearer ${k}` });
    return res.status === 404 ? formatOnly(/^sk-[\w-]{16,}$/.test(k), "Key Qwen diawali sk-") : res;
  },
  SUPABASE_SECRET_KEY: (k) => get(`${env.supabaseUrl()}/storage/v1/bucket`, { apikey: k, authorization: `Bearer ${k}` }),
  // Instagram tidak punya endpoint gratis untuk menguji App ID atau App Secret sendirian; yang diuji formatnya.
  // Pasangan ID + secret baru terbukti benar saat pemilik bisnis pertama kali menekan Hubungkan Instagram.
  INSTAGRAM_APP_ID: async (k) => formatOnly(/^[0-9]{6,25}$/.test(k), "App ID Instagram berisi angka saja"),
  INSTAGRAM_APP_SECRET: async (k) => formatOnly(/^[0-9a-f]{32}$/i.test(k), "App Secret Instagram berisi 32 huruf/angka (0-9, a-f)"),
};

function formatOnly(ok: boolean, hint: string) {
  return ok ? new Response("ok", { status: 200 }) : new Response(`Format tidak cocok. ${hint}.`, { status: 400 });
}

function get(url: string, headers: Record<string, string> = {}) {
  return fetch(url, { headers, cache: "no-store", signal: AbortSignal.timeout(15_000) });
}

/** Plain-language reason for a rejected key, with where the right key comes from. */
const WHERE: Partial<Record<ProviderKey, string>> = {
  SNAPGEN_API_KEY: "Ambil key dari snapgen.ai, menu Service Integration (API Keys), salin utuh tanpa spasi. Akun perlu paket berbayar untuk Grok Lite dan Seedance",
  APIMART_API_KEY: "Ambil key dari dashboard APIMart, menu API Keys",
  APIFY_TOKEN: "Ambil token dari console.apify.com, Settings lalu API & Integrations",
  HEYGEN_API_KEY: "Ambil key dari app.heygen.com, Settings lalu API",
  GOOGLE_TTS_API_KEY: "Buat API key di console.cloud.google.com (APIs & Services, Credentials) pada project yang mengaktifkan Cloud Text-to-Speech API",
  GEMINI_API_KEY: "Buat API key di aistudio.google.com/apikey",
  QWEN_API_KEY: "Buat API key di Alibaba Cloud Model Studio (region Singapura), menu API Key; key dari region lain tidak berlaku",
  INSTAGRAM_APP_ID: "Salin Instagram app ID dari developers.facebook.com, app serahin, Instagram lalu API setup with Instagram login",
  INSTAGRAM_APP_SECRET: "Salin Instagram app secret dari halaman yang sama dengan Instagram app ID",
};
const rejected = (name: ProviderKey) =>
  `Provider menolak key ini: key salah, sudah dihapus, atau dari akun lain.${WHERE[name] ? ` ${WHERE[name]}.` : ""}`;

/** Sisa kredit untuk ditampilkan setelah tes (saat ini hanya SnapGen). */
async function balanceNote(name: ProviderKey, res: Response): Promise<string | null> {
  if (name !== "SNAPGEN_API_KEY") return null;
  const body = (await res.json().catch(() => ({}))) as { user_credit?: { available_credit?: number } };
  const c = body.user_credit?.available_credit;
  return typeof c === "number" ? `Sisa kredit SnapGen: ${c.toLocaleString("id-ID")}.` : null;
}

export async function testProviderKey(name: ProviderKey, key: string): Promise<{ ok: boolean; error: string | null; note?: string | null }> {
  try {
    const res = await CHECKS[name](key);
    if (res.ok) return { ok: true, error: null, note: await balanceNote(name, res) };
    const body = (await res.text()).replaceAll(key, "***").slice(0, 160);
    if (res.status === 401 || res.status === 403) return { ok: false, error: `${rejected(name)} (${res.status}). Jawaban provider: ${body}` };
    return { ok: false, error: `Provider menjawab ${res.status}. ${body}` };
  } catch (e) {
    return { ok: false, error: `Tidak bisa menghubungi provider: ${(e as Error).message.slice(0, 120)}` };
  }
}
