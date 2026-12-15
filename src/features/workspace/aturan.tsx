import type { WorkspaceCtx } from "@/lib/workspace/context";
import { ActionForm } from "@/components/action-form";
import { CATEGORIES, RULE_TYPES, TEMPLATES, type Category } from "@/lib/claims/templates";
import { addClaimRule, applyClaimTemplate, deleteClaimRule, saveClaimSettings, toggleClaimRule } from "@/app/t/[slug]/claims-actions";

type Rule = { id: string; rule_type: string; value: string; detail: string | null; active: boolean };

/**
 * Claim Library: aturan klaim yang diisi tenant sendiri. Sekar menulis naskah dan Tari memeriksa
 * hanya berdasarkan daftar ini; tidak ada aturan klaim bawaan dari karyawan AI atau Pusat Kendali.
 */
export async function AturanView({ ctx, searchParams }: { ctx: WorkspaceCtx; searchParams: { e?: string; ok?: string } }) {
  const { slug, base, supabase, tenant, role } = ctx;
  const editable = ["owner", "admin"].includes(role);
  const [{ data: rules }, { data: cfg }] = await Promise.all([
    supabase.from("claim_rules").select("id, rule_type, value, detail, active")
      .eq("tenant_id", tenant.id).order("created_at"),
    supabase.from("tenant_config").select("product_category, claims_whitelist_only").eq("tenant_id", tenant.id).single(),
  ]);
  const list = (rules ?? []) as Rule[];
  const category = ((cfg?.product_category as Category | undefined) ?? "umum");
  const activeCount = list.filter((r) => r.active).length;

  return (
    <>
      <header>
        <div className="eyebrow">Bahan kerja</div>
        <h1 className="text-2xl font-semibold">Aturan klaim</h1>
        <p className="mt-1 max-w-3xl text-sm text-[var(--ink-3)]">
          Daftar ini dipakai tim AI saat menulis naskah dan memeriksa konten. Tim AI tidak menambah larangan sendiri:
          yang diblok hanya yang tertulis di sini. Isi dan tanggung jawab klaim ada pada tim {tenant.name}.
        </p>
      </header>
      {searchParams.ok && <p className="rounded-xl bg-green-50 p-3 text-sm text-green-800">{Number(searchParams.ok) > 0 ? `${searchParams.ok} contoh aturan ditambahkan. Ubah atau hapus sesuai produk Anda.` : "Semua contoh sudah ada di daftar."}</p>}
      {searchParams.e && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{searchParams.e}</p>}
      {!activeCount && (
        <p className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          Aturan klaim belum diisi. Semua klaim akan lolos pemeriksaan aturan sampai daftar ini diisi.
        </p>
      )}
      {!editable && <p className="text-sm text-[var(--ink-3)]">Hanya pemilik atau admin workspace yang bisa mengubah aturan ini.</p>}

      <section className="card space-y-3">
        <h2 className="text-lg font-semibold">Kategori & cara pemeriksaan</h2>
        <ActionForm action={saveClaimSettings.bind(null, slug)} disabled={!editable} className="space-y-3">
          <label className="label max-w-xs">Kategori produk
            <select name="product_category" defaultValue={category} disabled={!editable} className="input">
              {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
          </label>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="claims_whitelist_only" defaultChecked={!!cfg?.claims_whitelist_only} disabled={!editable} className="mt-1" />
            <span><b>Wajib klaim dari daftar &quot;Klaim yang boleh&quot;.</b> Klaim produk di luar daftar itu akan diblok. Cocok untuk produk yang klaimnya diatur ketat.</span>
          </label>
        </ActionForm>
        {editable && (
          <form action={applyClaimTemplate.bind(null, slug)} className="flex flex-wrap items-center gap-3 border-t border-[var(--brand-line)] pt-3 text-sm">
            <input type="hidden" name="_base" value={base} />
            <input type="hidden" name="category" value={category} />
            <span className="text-[var(--ink-2)]">Belum tahu harus mulai dari mana? Tambahkan {TEMPLATES[category].length} contoh aturan untuk kategori ini, lalu ubah sesuai produk Anda.</span>
            <button className="btn-ghost">Pakai contoh</button>
          </form>
        )}
      </section>

      {RULE_TYPES.map((t) => {
        const rows = list.filter((r) => r.rule_type === t.id);
        return (
          <section key={t.id} className="card space-y-3">
            <div>
              <h2 className="text-lg font-semibold">{t.title} <span className="text-sm font-normal text-[var(--ink-3)]">{rows.filter((r) => r.active).length} aktif</span></h2>
              <p className="text-sm text-[var(--ink-3)]">{t.help}</p>
            </div>
            {rows.length > 0 && (
              <ul className="divide-y divide-[var(--brand-line)]">
                {rows.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center gap-3 py-2 text-sm">
                    <span className={`min-w-0 flex-1 ${r.active ? "" : "text-[var(--ink-3)] line-through"}`}>
                      {r.value}{r.detail ? <span className="text-[var(--ink-3)]"> · {t.detailLabel}: {r.detail}</span> : null}
                    </span>
                    {editable && (
                      <>
                        <form action={toggleClaimRule.bind(null, slug, r.id, !r.active)}>
                          <button className="text-xs text-[var(--brand)] underline">{r.active ? "Nonaktifkan" : "Aktifkan"}</button>
                        </form>
                        <form action={deleteClaimRule.bind(null, slug, r.id)}>
                          <button className="text-xs text-red-700 underline">Hapus</button>
                        </form>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {editable && (
              <ActionForm action={addClaimRule.bind(null, slug)} submit="Tambah" compact className="grid gap-2 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto] md:items-end">
                <input type="hidden" name="rule_type" value={t.id} />
                <label className="label">{t.valueLabel}<input name="value" required maxLength={500} placeholder={t.placeholder} className="input" /></label>
                {t.detailLabel
                  ? <label className="label">{t.detailLabel}<input name="detail" maxLength={500} required={t.id === "pronunciation"} placeholder={t.detailPlaceholder} className="input" /></label>
                  : <span className="hidden md:block" />}
              </ActionForm>
            )}
          </section>
        );
      })}
    </>
  );
}
