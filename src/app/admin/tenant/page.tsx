import Link from "next/link";
import { requireAdmin } from "@/lib/admin/auth";
import { TenantTable, type CreditRow, type TenantRow } from "../parts";

export default async function TenantList() {
  const { supabase } = await requireAdmin();
  const [{ data, error }, credit] = await Promise.all([supabase.rpc("admin_tenants"), supabase.rpc("admin_tenant_credits")]);
  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[34px] font-semibold leading-tight">Tenant</h1>
          <p className="text-sm text-[var(--ink-3)]">Kredit, biaya provider (modal), dan margin per tenant. Tenant sendiri hanya melihat kredit terpakai dan jatahnya.</p>
        </div>
        <Link href="/admin/tenant/baru" className="btn">+ Onboard tenant baru</Link>
      </header>
      {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error.message}</p>}
      <TenantTable rows={(data ?? []) as TenantRow[]} creditRows={(credit.data ?? []) as CreditRow[]} />
    </>
  );
}
