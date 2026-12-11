import Link from "next/link";
import { requireTenant } from "@/lib/tenant";

const NAV = [
  ["", "Dashboard"], ["kb", "Knowledge base"], ["riset", "Riset"], ["rencana", "Rencana"],
  ["approval", "Approval"], ["produksi", "Produksi"], ["jadwal", "Jadwal"], ["pengaturan", "Pengaturan"],
] as const;

export default async function TenantLayout({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { tenant, role } = await requireTenant(slug);
  return (
    <div className="min-h-screen md:flex">
      <aside className="border-b border-neutral-200 bg-white p-4 md:w-56 md:border-b-0 md:border-r">
        <Link href="/" className="text-xs text-neutral-500">← semua tenant</Link>
        <div className="mt-1 font-semibold">{tenant.name}</div>
        <div className="text-xs text-neutral-500">peran: {role}</div>
        <nav className="mt-4 flex flex-wrap gap-1 md:flex-col">
          {NAV.map(([p, label]) => (
            <Link key={p} prefetch={true} href={`/t/${slug}${p ? `/${p}` : ""}`} className="rounded-md px-2 py-1.5 text-sm hover:bg-neutral-100">{label}</Link>
          ))}
        </nav>
      </aside>
      <main className="flex-1 space-y-6 p-4 md:p-8">{children}</main>
    </div>
  );
}
