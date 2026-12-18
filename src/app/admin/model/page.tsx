import { requireAdmin } from "@/lib/admin/auth";
import { ActionForm } from "@/components/action-form";
import type { PlatformSetting } from "@/lib/secrets";
import { savePlatformSetting } from "../actions";

type Row = { name: PlatformSetting; label: string; purpose: string; value: string | null; updated_at: string | null; category?: string };

/** What runs when neither Pusat Kendali nor env sets a value (mirrors the code defaults). */
const CODE_DEFAULT: Record<PlatformSetting, string> = {
  AI_ROUTE_WRITER: "apimart:claude-sonnet-5-5",
  AI_ROUTE_FAST: "apimart:gemini-3.8-flash",
  AI_FALLBACK_ROUTES: "(tidak ada) · contoh: gemini:gemini-pro-latest,gemini:gemini-flash-latest",
  AI_ROUTE_EMBEDDING: "apimart:text-embedding-3-small",
  MEDIA_IMAGE_MODEL: "gemini-nano-banana-3",
  APIMART_VIDEO_MODEL: "veo3.1-lite",
  STUDIO_TTS_VOICE: "id-ID-Chirp3-HD-Aoede",
  STUDIO_GEMINI_TTS_MODEL: "gemini-2.5-flash-preview-tts",
  QWEN_WORKSPACE_ID: "(kosong: suara Qwen belum aktif) · lihat di konsol Model Studio, menu Workspace",
  QWEN_TTS_MODEL: "qwen-audio-3.1-tts-flash",
};

export default async function ModelBawaan() {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.rpc("admin_platform_settings");
  // Credit prices live on the Kredit page; only model routes belong here.
  const rows = ((data ?? []) as Row[]).filter((r) => r.category !== "kredit" && r.name in CODE_DEFAULT);
  return (
    <>
      <div>
        <h1 className="text-[34px] font-semibold leading-tight">Model bawaan</h1>
        <p className="text-sm text-[var(--ink-3)]">Berlaku untuk semua tenant. Override per tenant ada di halaman tiap tenant. Kosongkan untuk kembali ke env Vercel atau bawaan kode.</p>
      </div>
      {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error.message}</p>}
      <div className="space-y-3">
        {rows.map((s) => {
          const env = process.env[s.name];
          const effective = s.value ?? env ?? CODE_DEFAULT[s.name];
          const from = s.value ? "Pusat Kendali" : env ? "env Vercel" : "bawaan kode";
          return (
            <section key={s.name} className="card space-y-2">
              <h2 className="h2">{s.label}</h2>
              <p className="text-sm text-[var(--ink-3)]">{s.purpose}</p>
              <p className="text-xs">Yang berjalan sekarang: <code className="font-mono">{effective}</code> <span className="text-[var(--ink-3)]">({from})</span></p>
              <ActionForm action={savePlatformSetting.bind(null, s.name)} compact className="flex flex-wrap items-end gap-3">
                <label className="label min-w-0 flex-1"><span className="font-mono text-[11px] text-[var(--ink-3)]">{s.name}</span>
                  <input name="value" defaultValue={s.value ?? ""} className="input font-mono" placeholder={env ?? CODE_DEFAULT[s.name]} />
                </label>
              </ActionForm>
            </section>
          );
        })}
      </div>
    </>
  );
}
