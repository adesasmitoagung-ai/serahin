import Link from "next/link";
import { loadWorkspace, tenantSlugForAdmin } from "@/lib/workspace/context";
import { FEATURES, GROUP_LABEL, featureState, type FeatureGroup, type Resolved } from "@/lib/workspace/features";
import { themeVars } from "@/lib/theme";
import { NavLinks, type NavItem } from "@/components/nav-links";

const STATE_NOTE: Record<Resolved, string> = { on: "", soon: " · segera", off: " · mati di klien" };

/**
 * Ruang kerja tenant di Pusat Kendali: menu berisi SEMUA fitur, termasuk yang mati atau "segera" di dashboard
 * klien, supaya super-admin bisa melihat dan menyiapkan semuanya. Tampilan memakai tema tenant.
 */
export default async function PusatRuangLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const slug = await tenantSlugForAdmin(id);
  const { tenant, branding, active, features, base } = await loadWorkspace(slug, "pusat");
  const groups = (Object.keys(GROUP_LABEL) as FeatureGroup[])
    .map((g) => ({
      g,
      items: FEATURES.filter((f) => f.group === g && f.inMenu !== false).map((f): NavItem => {
        const s = featureState(f, active, features);
        return { path: f.path, label: `${f.label}${STATE_NOTE[s]}`, icon: f.key, also: f.also };
      }),
    }))
    .filter((x) => x.items.length);
  return (
    <div data-theme-root style={themeVars(branding) as React.CSSProperties} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--brand-line)] bg-white px-4 py-3">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-[var(--ink-3)]">Pusat Kendali · ruang kerja tenant</div>
          <div className="truncate text-lg font-semibold">{tenant.name}</div>
          <div className="text-xs text-[var(--ink-3)]">
            Sama dengan dashboard klien, ditambah fitur yang belum dibuka untuk klien. Perubahan di sini langsung berlaku untuk klien.
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={`/admin/tenant/${id}`} className="btn-ghost">Pengaturan tenant</Link>
          <Link href={`/t/${slug}`} className="btn-ghost">Lihat sebagai klien</Link>
        </div>
      </div>
      <div className="md:flex md:gap-6">
        <aside className="md:w-56 md:shrink-0">
          <div className="md:hidden"><NavLinks base={base} items={groups.flatMap((x) => x.items)} /></div>
          <div className="hidden md:block">
            {groups.map(({ g, items }) => (
              <div key={g} className="mt-3 first:mt-0">
                <div className="px-3 text-xs font-semibold text-[var(--ink-3)]">{GROUP_LABEL[g]}</div>
                <NavLinks base={base} items={items} compact />
              </div>
            ))}
          </div>
        </aside>
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </div>
  );
}
