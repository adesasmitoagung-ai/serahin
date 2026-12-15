import Link from "next/link";
import type { WorkspaceCtx } from "@/lib/workspace/context";
import { FEATURES, featureVisible } from "@/lib/workspace/features";

/**
 * Tab di dalam Hasil produksi: Video, Perpustakaan aset, Karakter & Model AI. Sesuai draft yang disepakati,
 * aset dan karakter tidak punya baris sendiri di menu kiri, jadi dibuka dari sini.
 */
export function ProduksiTabs({ ctx, current }: { ctx: WorkspaceCtx; current: "produksi" | "aset" | "karakter" }) {
  const tabs = [
    { key: "produksi", label: "Video" },
    { key: "aset", label: "Perpustakaan aset" },
    { key: "karakter", label: "Karakter & Model AI" },
  ].flatMap((t) => {
    const f = FEATURES.find((x) => x.key === t.key);
    return f && featureVisible(f, ctx.active, ctx.features) ? [{ ...t, href: `${ctx.base}/${f.path}` }] : [];
  });
  if (tabs.length < 2) return null;
  return (
    <nav aria-label="Bagian Hasil produksi" className="flex flex-wrap gap-1 border-b border-[var(--brand-line)]">
      {tabs.map((t) => {
        const on = t.key === current;
        return (
          <Link key={t.key} href={t.href} aria-current={on ? "page" : undefined}
            className={`-mb-px border-b-2 px-3 py-2 text-sm ${on ? "border-[var(--brand)] font-semibold text-[var(--brand)]" : "border-transparent text-[var(--ink-2)] hover:text-[var(--brand)]"}`}>
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
