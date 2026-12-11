import { requireTenant } from "@/lib/tenant";
import { saveConfig } from "../actions";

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
  const { supabase, tenant, role } = await requireTenant(slug);
  const { data: cfg } = await supabase.from("tenant_config").select("*").eq("tenant_id", tenant.id).single();
  const editable = ["owner", "admin"].includes(role);
  return (
    <>
      <h1 className="text-xl font-semibold">Pengaturan tenant</h1>
      <p className="text-sm text-neutral-600">Kode pipeline sama untuk semua klien. Yang membedakan hanya konfigurasi ini.</p>
      {sp.ok && <p className="text-sm text-green-700">Tersimpan.</p>}
      {sp.e && <p className="text-sm text-red-600">{sp.e}</p>}
      <form action={saveConfig.bind(null, slug)} className="grid gap-4 md:grid-cols-2">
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
    </>
  );
}
