import { FilePicker } from "@/components/file-picker";
import type { WorkspaceCtx } from "@/lib/workspace/context";
import { BUSINESS_KINDS, BUSINESS_LABEL } from "@/lib/workspace/vocab";
import { saveConfig, saveBranding } from "@/app/t/[slug]/actions";
import { ThemePicker } from "@/components/theme-picker";
import { ActionForm } from "@/components/action-form";
import { inviteMember, revokeInvite } from "@/app/t/[slug]/launch-actions";

const ROLE_LABEL: Record<string, string> = { owner: "Pemilik", admin: "Admin", editor: "Anggota tim", approver: "Penyetuju konten" };

const FIELDS: [string, string][] = [
  ["voice", "Suara & aturan (tone, pillars, audience, forbidden)"],
  ["offer", "Offer & CTA (buy_url, wa_number, price, promo_code)"],
  ["slots", "Jam tayang per platform (HH:MM)"],
  ["approval_policy", "Kebijakan approval (max_pending)"],
];

export async function PengaturanView({ ctx, searchParams }: { ctx: WorkspaceCtx; searchParams: { e?: string; ok?: string } }) {
  const { slug, base } = ctx;
  const sp = searchParams;
  const { supabase, tenant, role, branding } = ctx;
  const [{ data: cfg }, { data: invites }, { count: members }] = await Promise.all([
    supabase.from("tenant_config").select("*").eq("tenant_id", tenant.id).single(),
    supabase.from("tenant_invites").select("id, email, role, accepted_at").eq("tenant_id", tenant.id).order("created_at"),
    supabase.from("memberships").select("user_id", { count: "exact", head: true }).eq("tenant_id", tenant.id),
  ]);
  const editable = ["owner", "admin"].includes(role);
  return (
    <>
      <header><h1 className="page-title">Pengaturan</h1><p className="page-lead">Atur tampilan kantor, foto pemilik, dan siapa saja dari tim Anda yang boleh ikut menyetujui konten.</p></header>
      {sp.ok && <p className="rounded-xl bg-green-50 p-3 text-sm text-green-800">Tersimpan.</p>}
      {sp.e && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{sp.e}</p>}
      <form action={saveBranding.bind(null, slug)} className="card space-y-5">
        <input type="hidden" name="_base" value={base} />
        <div>
          <h2 className="text-lg font-semibold">Tampilan workspace</h2>
          <p className="text-sm text-[var(--ink-3)]">Sesuaikan warna kantor dengan identitas brand. Perubahan langsung terlihat; klik Simpan agar berlaku untuk semua anggota tim.</p>
        </div>
        <ThemePicker initial={branding} disabled={!editable} />
        <label className="label max-w-md">Jenis bisnis
          <select name="business" disabled={!editable} defaultValue={ctx.vocab.kind} className="input">
            {BUSINESS_KINDS.map((k) => <option key={k} value={k}>{BUSINESS_LABEL[k]}</option>)}
          </select>
          <span className="mt-1 block text-xs font-normal text-[var(--ink-3)]">Menentukan istilah di dashboard, mis. &ldquo;produk&rdquo; dan &ldquo;pelanggan&rdquo; atau &ldquo;buku&rdquo; dan &ldquo;pembaca&rdquo;.</span>
        </label>
        <div className="grid gap-4 md:grid-cols-3">
          <label className="label">Nama sapaan<input name="display_name" disabled={!editable} defaultValue={branding.display_name ?? ""} placeholder="Contoh: Bu Siwi" className="input" /></label>
          <label className="label">Tanggal launch (opsional)<input type="date" name="launch_date" disabled={!editable} defaultValue={branding.launch_date ?? ""} className="input" /></label>
          <label className="label">Label hitung mundur<input name="launch_label" disabled={!editable} defaultValue={branding.launch_label ?? ""} placeholder={`Menuju launch ${ctx.vocab.produk}`} className="input" /></label>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          {branding.author_photo_url
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={branding.author_photo_url} alt={`Foto ${ctx.vocab.pemilik}`} className="h-16 w-16 rounded-full border-2 border-[var(--brand)] object-cover" />
            : <span className="grid h-16 w-16 place-items-center rounded-full bg-[var(--brand-soft)] text-xs text-[var(--ink-3)]">foto</span>}
          <div className="min-w-64 flex-1"><span className="label mb-1">Foto {ctx.vocab.pemilik}</span><FilePicker name="author_photo" accept="image/jpeg,image/png,image/webp" disabled={!editable} compact label="Pilih foto" hint="JPG, PNG, atau WebP, maks 3 MB" /></div>
        </div>
        {editable && <button className="btn">Simpan tampilan</button>}
      </form>
      <section id="tim" className="card scroll-mt-6">
        <h2 className="text-lg font-semibold">Tim internal</h2>
        <p className="text-sm text-[var(--ink-3)]">Undang tim {branding.display_name || tenant.name} agar bisa menjawab pertanyaan, mengelola daftar pembaca, dan menyetujui konten. Mereka cukup masuk di halaman login memakai email yang diundang.</p>
        <p className="mt-2 text-sm"><b>{members ?? 0}</b> orang sudah punya akses.</p>
        <ul className="mt-3 divide-y divide-[var(--brand-line)]">
          {(invites ?? []).map((i) => (
            <li key={i.id} className="flex flex-wrap items-center gap-3 py-2 text-sm">
              <span className="min-w-0 flex-1">{i.email}</span>
              <span className="badge">{ROLE_LABEL[i.role] ?? i.role}</span>
              <span className={`text-xs ${i.accepted_at ? "text-green-700" : "text-[var(--ink-3)]"}`}>{i.accepted_at ? "sudah bergabung" : "menunggu login pertama"}</span>
              {editable && !i.accepted_at && <form action={revokeInvite.bind(null, slug, i.id)}><button className="text-xs text-[var(--ink-3)] hover:text-red-700">Batalkan</button></form>}
            </li>))}
        </ul>
        {editable && (
          <ActionForm action={inviteMember.bind(null, slug)} submit="Undang" className="mt-3 grid gap-3 md:grid-cols-[1fr_220px]">
            <label className="label">Email<input name="email" type="email" required placeholder="nama@email.com" className="input" /></label>
            <label className="label">Peran<select name="role" defaultValue="editor" className="input">
              <option value="editor">Anggota tim (isi jawaban, kelola pembaca)</option>
              <option value="approver">Penyetuju konten</option>
              <option value="admin">Admin (bisa mengundang)</option>
            </select></label>
          </ActionForm>)}
      </section>
      <details className="card">
      <summary className="cursor-pointer font-semibold">Pengaturan lanjutan (operator)</summary>
      <p className="mt-2 text-sm text-[var(--ink-3)]">Kode pipeline sama untuk semua klien. Yang membedakan hanya konfigurasi ini. Kuota, model AI, AI Twin, dan riset otomatis diatur tim serahin.</p>
      <form action={saveConfig.bind(null, slug)} className="mt-4 grid gap-4 md:grid-cols-2">
        <input type="hidden" name="_base" value={base} />
        {FIELDS.map(([k, label]) => (
          <label key={k} className="label card">
            {label}
            <textarea name={k} rows={8} disabled={!editable} defaultValue={JSON.stringify(cfg?.[k] ?? {}, null, 2)} className="input font-mono text-xs" />
          </label>
        ))}
        <div className="card space-y-3">
          <label className="label">Zona waktu<input name="timezone" disabled={!editable} defaultValue={cfg?.timezone} className="input" /></label>
          {editable && <button className="btn">Simpan</button>}
        </div>
      </form>
      </details>
    </>
  );
}
