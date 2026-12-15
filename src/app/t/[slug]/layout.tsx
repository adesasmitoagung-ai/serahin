import Link from "next/link";
import { requireTenant } from "@/lib/tenant";
import { themeVars } from "@/lib/theme";
import { NavLinks, type NavItem } from "@/components/nav-links";
import { getPlaybook, intakeStats } from "@/lib/playbooks";

/** Menu follows the reader's journey: team → content → launch → readers → media. */
const SUPPORT: NavItem[] = [
  { path: "kb", label: "Isi buku" }, { path: "riset", label: "Riset" }, { path: "pengaturan", label: "Pengaturan" },
];

export default async function TenantLayout({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { supabase, tenant, role, branding } = await requireTenant(slug);
  const [{ data: ans }, { count: pending }, { count: hot }] = await Promise.all([
    supabase.from("intake_answers").select("question_key, answer").eq("tenant_id", tenant.id),
    supabase.from("content_items").select("id", { count: "exact", head: true }).eq("tenant_id", tenant.id).eq("status", "pending_approval"),
    supabase.from("contacts").select("id", { count: "exact", head: true }).eq("tenant_id", tenant.id).eq("segment", "lead").eq("stage", "hot"),
  ]);
  const open = intakeStats(getPlaybook(), Object.fromEntries((ans ?? []).map((r) => [r.question_key, r.answer]))).openCritical.length;
  const NAV: NavItem[] = [
    { path: "", label: "Kantor tim" },
    { path: "tim", label: "Tim & kemampuan" },
    { path: "pertanyaan", label: "Pertanyaan untuk tim", badge: open },
    { path: "approval", label: "Persetujuan", badge: pending ?? 0 },
    { path: "rencana", label: "Kalender konten", also: ["jadwal"] },
    { path: "produksi", label: "Studio" },
    { path: "launch", label: "Launch & pre-order" },
    { path: "leads", label: "Leads & Closing", also: ["pembaca"], badge: hot ?? 0 },
    { path: "penulis", label: "Penulis & PR", also: ["media"] },
  ];
  const photo = branding.author_photo_url;
  return (
    <div data-theme-root className="min-h-screen bg-[var(--ground)] md:flex" style={themeVars(branding) as React.CSSProperties}>
      <aside className="print:hidden border-b border-[var(--brand-line)] bg-white/80 p-4 md:sticky md:top-0 md:h-screen md:w-60 md:shrink-0 md:border-b-0 md:border-r">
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
        <div className="mt-5 hidden px-3 text-[11px] font-semibold uppercase tracking-wide text-[var(--ink-3)] md:block">Bahan kerja</div>
        <div className="mt-1"><NavLinks base={`/t/${slug}`} items={SUPPORT} small /></div>
        <div className="mt-6 hidden text-xs text-[var(--ink-3)] md:block">Didukung <b className="text-[var(--brand)]">serahin.ai</b></div>
      </aside>
      <main className="min-w-0 flex-1 space-y-6 p-4 md:p-8 print:p-0">{children}</main>
    </div>
  );
}
