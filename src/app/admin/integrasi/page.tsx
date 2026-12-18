import { requireAdmin } from "@/lib/admin/auth";
import { ActionForm } from "@/components/action-form";
import { keySource } from "@/lib/secrets";
import { ProviderTable, Section, type CostRow, type KeyRow } from "../parts";
import { clearProviderKey, savePlatformSetting, saveProviderKey, testProviderKeyNow } from "../actions";
import { loadPlatformConfig } from "@/lib/secrets";
import { defaultVoice, VOICES } from "@/lib/media/tts";
import { VoiceTest } from "./voice-test";
import { KEY_USES } from "@/lib/admin/key-uses";


const when = (s: string | null) => (s ? new Date(s).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "medium", timeStyle: "short" }) : "");

/** Order on the page: what the live employees need first, optional engines and fallbacks after. */
const ORDER = ["APIMART_API_KEY", "GOOGLE_TTS_API_KEY", "GEMINI_API_KEY", "APIFY_TOKEN", "YOUTUBE_API_KEY", "SUPABASE_SECRET_KEY", "SNAPGEN_API_KEY", "HEYGEN_API_KEY", "SUMOPOD_API_KEY", "OPENROUTER_API_KEY", "QWEN_API_KEY"];
const rank = (n: string) => (ORDER.indexOf(n) + 1 || ORDER.length + 1);
/** Keys still to fill come first, so a new slot (like SnapGen) is never buried under keys that already work. */
const SRC_RANK = { kosong: 0, env: 1, pusat: 2 } as const;
/** 0 = needs a key now (empty or rejected), then env-only, then stored and working. */
const need = (k: KeyRow) => (k.configured && k.last_test_ok === false ? 0 : SRC_RANK[keySource(k.name, k.configured)]);
const CHIP = { kosong: "border-red-200 bg-red-50 text-red-700", env: "border-[var(--brand-line)] bg-white text-[var(--ink-2)]", pusat: "border-teal-200 bg-[var(--brand-soft)] text-[var(--brand-ink)]" } as const;
const CHIP_TEXT = { kosong: "belum diisi", env: "dari env", pusat: "tersimpan" } as const;

export default async function Integrasi() {
  const { supabase } = await requireAdmin();
  await loadPlatformConfig();
  const [{ data, error }, { data: costs }, { data: settings }] = await Promise.all([
    supabase.rpc("admin_provider_keys"),
    supabase.rpc("admin_provider_costs"),
    supabase.rpc("admin_platform_settings"),
  ]);
  // Workspace ID Qwen diisi di kartu Qwen sendiri, di samping key-nya (juga tetap ada di Model bawaan).
  const qwenWs = ((settings ?? []) as { name: string; value: string | null }[]).find((s) => s.name === "QWEN_WORKSPACE_ID")?.value ?? null;
  const rows = ((data ?? []) as KeyRow[]).slice().sort((a, b) =>
    need(a) - need(b) || rank(a.name) - rank(b.name));
  const filled = rows.filter((k) => keySource(k.name, k.configured) !== "kosong").length;
  return (
    <>
      <div>
        <h1 className="text-[34px] font-semibold leading-tight">Integrasi &amp; API Key</h1>
        <p className="text-sm text-[var(--ink-3)]">
          Kunci API layanan yang dipakai karyawan AI, satu set untuk semua tenant. Disimpan terenkripsi di Supabase Vault, tidak pernah ditampilkan lagi,
          dan tenant tidak pernah melihat atau mengisinya. Bila kosong di sini, sistem memakai env Vercel dengan nama yang sama. Tes hanya memanggil endpoint gratis (akun atau daftar model).
        </p>
      </div>
      {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error.message}</p>}
      {!error && !rows.length && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">Daftar kunci kosong. Migrasi Pusat Kendali belum terpasang di database ini.</p>}
      {rows.length > 0 && (
        <nav aria-label="Lompat ke kunci" className="flex flex-wrap gap-2">
          {rows.map((k) => {
            const src = keySource(k.name, k.configured);
            const bad = k.configured && k.last_test_ok === false;
            return (
              <a key={k.name} href={`#${k.name}`} className={`rounded-full border px-3 py-1 text-xs font-semibold transition hover:shadow-sm ${bad ? CHIP.kosong : CHIP[src]}`}>
                {k.label} <span className="font-normal opacity-80">· {bad ? "ditolak, ganti key" : CHIP_TEXT[src]}</span>
              </a>
            );
          })}
        </nav>
      )}
      <Section title="Isi API key" aside={`${filled} dari ${rows.length} terisi`}>
      <div className="grid gap-3 xl:grid-cols-2">
        {rows.map((k) => {
          const src = keySource(k.name, k.configured);
          return (
            <section key={k.name} id={k.name} className="card scroll-mt-6 space-y-3 target:ring-2 target:ring-[var(--accent)]">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="h2">{k.label}</h2>
                  <p className="text-sm text-[var(--ink-3)]">{k.name === "QWEN_API_KEY" ? k.purpose.replace(" di Model bawaan", " di bawah") : k.purpose}</p>
                  <p className="mt-1 font-mono text-[11px] text-[var(--ink-3)]">{k.name}</p>
                </div>
                <div className="text-right text-xs">
                  {src === "pusat" && k.last_test_ok === false && <span className="rounded-full bg-red-50 px-2.5 py-0.5 font-medium text-red-700">Tersimpan ••••{k.hint}, ditolak provider</span>}
                  {src === "pusat" && k.last_test_ok !== false && <span className="badge">Tersimpan ••••{k.hint}</span>}
                  {src === "env" && <span className="badge">Dari env Vercel</span>}
                  {src === "kosong" && <span className="rounded-full bg-red-50 px-2.5 py-0.5 font-medium text-red-700">Belum diisi</span>}
                  {k.last_test_at && (
                    <p className={`mt-1 ${k.last_test_ok ? "text-green-700" : "text-red-700"}`}>
                      {k.last_test_ok ? "Lolos tes" : "Tes gagal"} · {when(k.last_test_at)}
                    </p>
                  )}
                </div>
              </div>
              {KEY_USES[k.name] && (
                <div className="rounded-xl bg-[var(--ground)] p-3 text-sm">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[var(--ink-3)]">Dipakai untuk</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[var(--ink-2)]">
                    {KEY_USES[k.name].uses.map((u) => <li key={u}>{u}</li>)}
                  </ul>
                  <p className="mt-2 text-xs text-[var(--ink-3)]"><b className="font-semibold text-[var(--ink-2)]">Karyawan AI:</b> {KEY_USES[k.name].who}</p>
                  <p className="text-xs text-[var(--ink-3)]"><b className="font-semibold text-[var(--ink-2)]">Bila kosong / saldo habis:</b> {KEY_USES[k.name].ifEmpty}</p>
                </div>
              )}
              {k.last_test_ok === false && k.last_error && (
                <p className="rounded-lg bg-red-50 p-2 text-xs text-red-700">
                  Kunci ini belum bisa dipakai. {k.last_error.startsWith("Key ditolak") ? "Provider menolak key ini: key salah, sudah dihapus, atau dari akun lain. Tempel key yang benar di bawah. " : ""}{k.last_error}
                </p>
              )}
              <ActionForm action={saveProviderKey.bind(null, k.name)} submit={k.configured ? "Ganti dan tes" : "Simpan dan tes"} compact className="flex flex-wrap items-end gap-3">
                <label className="label min-w-0 flex-1">{k.configured ? "Key baru" : "Key"}
                  <input name="value" type="password" autoComplete="off" spellCheck={false} required className="input font-mono" placeholder={`tempel API key ${k.label} di sini`} aria-label={`API key ${k.label}`} />
                </label>
              </ActionForm>
              {k.name === "QWEN_API_KEY" && (
                <div className="space-y-2 rounded-xl border border-[var(--brand-line)] p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold">Workspace ID Qwen (untuk suara)</p>
                    {qwenWs
                      ? <span className="badge">Terisi: <span className="font-mono">{qwenWs}</span></span>
                      : <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800">Belum diisi: suara Qwen belum aktif</span>}
                  </div>
                  <p className="text-xs text-[var(--ink-3)]">Ada di konsol Alibaba Cloud Model Studio (region Singapura), menu Workspace. Boleh tempel ID-nya saja atau seluruh alamat endpoint; sistem mengambil ID-nya. Bukan rahasia.</p>
                  <ActionForm action={savePlatformSetting.bind(null, "QWEN_WORKSPACE_ID")} submit={qwenWs ? "Ganti Workspace ID" : "Simpan Workspace ID"} compact className="flex flex-wrap items-end gap-3">
                    <label className="label min-w-0 flex-1">Workspace ID
                      <input name="value" defaultValue={qwenWs ?? ""} autoComplete="off" spellCheck={false} className="input font-mono" placeholder="contoh: ws-xxxxxxxxxxxx" aria-label="Workspace ID Qwen" />
                    </label>
                  </ActionForm>
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                {src !== "kosong" && <form action={testProviderKeyNow.bind(null, k.name)}><button className="btn-ghost">Tes sekarang</button></form>}
                {k.configured && <form action={clearProviderKey.bind(null, k.name)}><button className="btn-danger">Hapus dari Pusat Kendali</button></form>}
              </div>
            </section>
          );
        })}
      </div>
      </Section>
      <Section title="Status dan biaya per integrasi" aside="Bulan ini, biaya modal ke provider">
        <ProviderTable keys={rows} costs={(costs ?? []) as CostRow[]} />
      </Section>
      <Section title="Uji suara narator Studio" aside="Google Text-to-Speech, Qwen, atau Gemini · Bahasa Indonesia">
        <div className="card space-y-2">
          <p className="text-sm text-[var(--ink-3)]">
            Dengarkan contoh tiap suara. Urutan vendor: key Google Text-to-Speech bila ada; bila belum, Qwen (key Qwen + Workspace ID Qwen di kartu Qwen di atas; suara wanita dan pria dipetakan ke suara Qwen); lalu Gemini (AI Studio, kuota gratis terbatas). Bila kuota gratis Qwen habis, suara otomatis pindah ke Gemini. Suara yang sama dipakai untuk pesan suara balasan lead. Suara default untuk semua tenant diatur di Model &amp; tarif, nama <span className="font-mono">STUDIO_TTS_VOICE</span>.
          </p>
          <VoiceTest voices={VOICES} current={defaultVoice()} />
        </div>
      </Section>
    </>
  );
}
