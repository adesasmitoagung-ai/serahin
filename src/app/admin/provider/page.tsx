import { requireAdmin } from "@/lib/admin/auth";
import { ActionForm } from "@/components/action-form";
import { keySource } from "@/lib/secrets";
import { ProviderTable, Section, type CostRow, type KeyRow } from "../parts";
import { clearProviderKey, saveProviderKey, testProviderKeyNow } from "../actions";


const when = (s: string | null) => (s ? new Date(s).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "medium", timeStyle: "short" }) : "");

export default async function ProviderBiaya() {
  const { supabase } = await requireAdmin();
  const [{ data, error }, { data: costs }] = await Promise.all([supabase.rpc("admin_provider_keys"), supabase.rpc("admin_provider_costs")]);
  const rows = (data ?? []) as KeyRow[];
  return (
    <>
      <div>
        <h1 className="text-[34px] font-semibold leading-tight">Provider &amp; biaya AI</h1>
        <p className="text-sm text-[var(--ink-3)]">
          Satu set key untuk semua tenant. Disimpan terenkripsi di Supabase Vault, tidak pernah ditampilkan lagi, dan tenant tidak pernah melihat atau mengisinya.
          Bila kosong di sini, sistem memakai env Vercel dengan nama yang sama. Tes hanya memanggil endpoint akun yang gratis.
        </p>
      </div>
      {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error.message}</p>}
      <ProviderTable keys={rows} costs={(costs ?? []) as CostRow[]} />
      <Section title="Kunci provider">
      <div className="space-y-3">
        {rows.map((k) => {
          const src = keySource(k.name, k.configured);
          return (
            <section key={k.name} className="card space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="h2">{k.label}</h2>
                  <p className="text-sm text-[var(--ink-3)]">{k.purpose}</p>
                  <p className="mt-1 font-mono text-[11px] text-[var(--ink-3)]">{k.name}</p>
                </div>
                <div className="text-right text-xs">
                  {src === "pusat" && <span className="badge">Tersimpan ••••{k.hint}</span>}
                  {src === "env" && <span className="badge">Dari env Vercel</span>}
                  {src === "kosong" && <span className="rounded-full bg-red-50 px-2.5 py-0.5 font-medium text-red-700">Belum diisi</span>}
                  {k.last_test_at && (
                    <p className={`mt-1 ${k.last_test_ok ? "text-green-700" : "text-red-700"}`}>
                      {k.last_test_ok ? "Lolos tes" : "Tes gagal"} · {when(k.last_test_at)}
                    </p>
                  )}
                </div>
              </div>
              {k.last_test_ok === false && k.last_error && <p className="rounded-lg bg-red-50 p-2 text-xs text-red-700">{k.last_error}</p>}
              <ActionForm action={saveProviderKey.bind(null, k.name)} submit={k.configured ? "Ganti dan tes" : "Simpan dan tes"} compact className="flex flex-wrap items-end gap-3">
                <label className="label min-w-0 flex-1">{k.configured ? "Key baru" : "Key"}
                  <input name="value" type="password" autoComplete="off" spellCheck={false} required className="input font-mono" placeholder="tempel key di sini" />
                </label>
              </ActionForm>
              <div className="flex flex-wrap gap-2">
                {src !== "kosong" && <form action={testProviderKeyNow.bind(null, k.name)}><button className="btn-ghost">Tes sekarang</button></form>}
                {k.configured && <form action={clearProviderKey.bind(null, k.name)}><button className="btn-danger">Hapus dari Pusat Kendali</button></form>}
              </div>
            </section>
          );
        })}
      </div>
      </Section>
    </>
  );
}
