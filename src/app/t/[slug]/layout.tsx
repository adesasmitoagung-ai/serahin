import Link from "next/link";
import { requireTenant } from "@/lib/tenant";
import { themeVars } from "@/lib/theme";
import { NavLinks } from "@/components/nav-links";

const NAV = [
  ["", "Kantor tim"], ["approval", "Persetujuan"], ["rencana", "Rencana konten"], ["riset", "Riset"],
  ["produksi", "Produksi"], ["jadwal", "Jadwal tayang"], ["kb", "Isi buku"], ["pengaturan", "Pengaturan"],
] as const;

export default async function TenantLayout({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { tenant, role, branding } = await requireTenant(slug);
  const photo = branding.author_photo_url;
  return (
    <div data-theme-root className="min-h-screen bg-[var(--ground)] md:flex" style={themeVars(branding) as React.CSSProperties}>
      <aside className="border-b border-[var(--brand-line)] bg-white/80 p-4 md:sticky md:top-0 md:h-screen md:w-60 md:shrink-0 md:border-b-0 md:border-r">
        <Link href="/" className="text-xs text-[var(--ink-3)] hover:text-[var(--brand)]">← semua workspace</Link>
        <div className="mt-3 flex items-center gap-3">
          {photo
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={photo} alt="" className="h-11 w-11 rounded-full border-2 border-[var(--brand)] object-cover" />
            : <span className="grid h-11 w-11 place-items-center rounded-full bg-[var(--brand)] font-semibold text-white">{tenant.name[0]}</span>}
          <div className="min-w-0">
            <div className="truncate font-semibold text-[var(--ink)]">{tenant.name}</div>
            <div className="text-xs text-[var(--ink-3)]">{role === "owner" ? "Pemilik" : role === "approver" ? "Approver" : role === "admin" ? "Admin" : "Editor"}</div>
          </div>
        </div>
        <NavLinks base={`/t/${slug}`} items={NAV} />
        <div className="mt-6 hidden text-xs text-[var(--ink-3)] md:block">Didukung <b className="text-[var(--brand)]">serahin.ai</b></div>
      </aside>
      <main className="min-w-0 flex-1 space-y-6 p-4 md:p-8">{children}</main>
    </div>
  );
}
