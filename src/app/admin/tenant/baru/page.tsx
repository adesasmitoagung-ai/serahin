import { requireAdmin } from "@/lib/admin/auth";
import { createTenant } from "../../actions";

export default async function TenantBaru({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  await requireAdmin();
  const { e } = await searchParams;
  return (
    <>
      <div>
        <h1 className="text-[34px] font-semibold leading-tight">Onboard tenant baru</h1>
        <p className="text-sm text-[var(--ink-3)]">Anda menjadi pemilik pertama. Setelah dibuat, undang tim klien dari Pengaturan &gt; Tim internal.</p>
      </div>
      <form action={createTenant} className="card max-w-md space-y-3">
        <label className="label">Nama klien<input name="name" required className="input" placeholder="Fight For It" /></label>
        <label className="label">Slug URL<input name="slug" required pattern="[a-z0-9-]{3,40}" className="input" placeholder="fight-for-it" /></label>
        <label className="label">Prefix kode atribusi<input name="prefix" required pattern="[A-Za-z0-9]{2,5}" className="input" placeholder="FFI" /></label>
        <button className="btn w-full">Buat tenant</button>
        {e && <p className="text-sm text-red-600">{e}</p>}
      </form>
    </>
  );
}
