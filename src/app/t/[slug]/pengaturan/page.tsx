import { requireTenant } from "@/lib/tenant";
import { saveConfig, saveBranding } from "../actions";
import { ThemePicker } from "@/components/theme-picker";

const FIELDS: [string, string][] = [
  ["voice", "Suara & aturan (tone, pillars, audience, forbidden)"],
  ["offer", "Offer & CTA (buy_url, wa_number, price, promo_code)"],
  ["quotas", "Kuota harian (video per platform, carousel, image, story)"],
  ["slots", "Jam tayang per platform (HH:MM)"],
  ["avatar", "AI Twin HeyGen (avatar_id, voice_id)"],
  ["approval_policy", "Kebijakan approval (max_pending)"],
  ["ai", "Routing AI per tenant (default, agents)"],
  ["research", "Riset otomatis Apify/YouTube (enabled, hashtags, keywords, budget Rp/bulan)"],
];

export default async function Pengaturan({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ e?: string; ok?: string }> }) {
  const { slug } = await params;
  const sp = await searchParams;
  const { supabase, tenant, role, branding } = await requireTenant(slug);
  const { data: cfg } = await supabase.from("tenant_config").select("*").eq("tenant_id", tenant.id).single();
  const editable = ["owner", "admin"].includes(role);
  return (
    <>
      <h1 className="text-2xl font-semibold">Pengaturan</h1>
      {sp.ok && <p className="rounded-xl bg-green-50 p-3 text-sm text-green-800">Tersimpan.</p>}
      {sp.e && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{sp.e}</p>}
      <form action={saveBranding.bind(null, slug)} className="card space-y-5">
        <div>
          <h2 className="text-lg font-semibold">Tampilan workspace</h2>
          <p className="text-sm text-[var(--ink-3)]">Sesuaikan warna kantor dengan identitas brand. Perubahan langsung terlihat; klik Simpan agar berlaku untuk semua anggota tim.</p>
        </div>
        <ThemePicker initial={branding} disabled={!editable} />
        <div className="grid gap-4 md:grid-cols-3">
          <label className="label">Nama sapaan<input name="display_name" disabled={!editable} defaultValue={branding.display_name ?? ""} placeholder="Contoh: Bu Siwi" className="input" /></label>
          <label className="label">Tanggal launch (opsional)<input type="date" name="launch_date" disabled={!editable} defaultValue={branding.launch_date ?? ""} className="input" /></label>
          <label className="label">Label hitung mundur<input name="launch_label" disabled={!editable} defaultValue={branding.launch_label ?? ""} placeholder="Menuju launch buku" className="input" /></label>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          {branding.author_photo_url
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={branding.author_photo_url} alt="Foto penulis" className="h-16 w-16 rounded-full border-2 border-[var(--brand)] object-cover" />
            : <span className="grid h-16 w-16 place-items-center rounded-full bg-[var(--brand-soft)] text-xs text-[var(--ink-3)]">foto</span>}
          <label className="label">Foto penulis (JPG/PNG/WebP, maks 3 MB)<input type="file" name="author_photo" accept="image/jpeg,image/png,image/webp" disabled={!editable} className="mt-1 block text-sm" /></label>
        </div>
        {editable && <button className="btn">Simpan tampilan</button>}
      </form>
      <details className="card">
      <summary className="cursor-pointer font-semibold">Pengaturan lanjutan (operator)</summary>
      <p className="mt-2 text-sm text-[var(--ink-3)]">Kode pipeline sama untuk semua klien. Yang membedakan hanya konfigurasi ini.</p>
      <form action={saveConfig.bind(null, slug)} className="mt-4 grid gap-4 md:grid-cols-2">
        {FIELDS.map(([k, label]) => (
          <label key={k} className="label card">
            {label}
            <textarea name={k} rows={8} disabled={!editable} defaultValue={JSON.stringify(cfg?.[k] ?? {}, null, 2)} className="input font-mono text-xs" />
          </label>
        ))}
        <div className="card space-y-3">
          <label className="label">Label AI di caption<input name="ai_label_text" disabled={!editable} defaultValue={cfg?.ai_label_text} className="input" /></label>
          <label className="label">Zona waktu<input name="timezone" disabled={!editable} defaultValue={cfg?.timezone} className="input" /></label>
          {editable && <button className="btn">Simpan</button>}
        </div>
      </form>
      </details>
    </>
  );
}
