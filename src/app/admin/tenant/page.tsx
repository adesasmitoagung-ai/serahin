import Link from "next/link";
import { requireAdmin } from "@/lib/admin/auth";
import { TenantTable, type TenantRow } from "../parts";

export default async function TenantList() {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.rpc("admin_tenants");
  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[34px] font-semibold leading-tight">Tenant</h1>
          <p className="text-sm text-[var(--ink-3)]">Biaya provider (modal) per tenant. Tenant sendiri hanya melihat kredit terpakai dan terbeli.</p>
        </div>
        <Link href="/admin/tenant/baru" className="btn">+ Onboard tenant baru</Link>
      </header>
      {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error.message}</p>}
      <TenantTable rows={(data ?? []) as TenantRow[]} />
    </>
  );
}
