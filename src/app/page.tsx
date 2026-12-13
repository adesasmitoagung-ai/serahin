import Link from "next/link";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { isPlatformAdmin } from "@/lib/admin/auth";
import { Landing } from "@/components/landing/landing";

const PALETTE = {
  "--brand": "#0F766E", "--brand-ink": "#115E59", "--brand-soft": "#E6F2F0", "--brand-line": "#E3E6E4",
  "--ground": "#F6F7F6", "--ink": "#17201C", "--ink-2": "#3B4641", "--ink-3": "#5F6B66",
} as React.CSSProperties;
const TINTS = ["#0F766E", "#8a63d2", "#d99a00", "#1D4E89", "#B4532A", "#2F7D4F"];

export default async function Home({ searchParams }: { searchParams: Promise<{ v?: string }> }) {
  const supabase = await supabaseServer();
  const { data: claimsData } = await supabase.auth.getClaims();
  const claims = claimsData?.claims;
  if (!claims?.sub) {
    // Public landing page. ?v=ai or ?v=sdm switches the hero headline for ad tests.
    const { v } = await searchParams;
    return <Landing variant={v === "ai" || v === "sdm" ? v : "gabungan"} />;
  }
  // The serahin team works from Pusat Kendali; tenants land on their own workspace list.
  if (await isPlatformAdmin(supabase)) redirect("/admin");

  let { data: tenants } = await supabase.from("tenants").select("slug, name").order("name");
  if (!tenants?.length) {
    // Invited before their first login via another path: join now.
    const { data: joined } = await supabase.rpc("accept_invites");
    if (joined) ({ data: tenants } = await supabase.from("tenants").select("slug, name").order("name"));
  }
  if (tenants?.length === 1) redirect(`/t/${tenants[0].slug}`);
  const email = typeof claims.email === "string" ? claims.email : null;

  return (
    <div style={PALETTE} className="min-h-screen bg-[var(--ground)] text-[var(--ink)]">
      <header className="border-b border-[var(--brand-line)] bg-white/80 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-5 py-4">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-[var(--brand)] text-sm font-bold text-white">s</span>
            <span className="text-[17px] font-semibold tracking-tight">serahin<span className="text-[var(--brand)]">.ai</span></span>
          </Link>
          <div className="flex items-center gap-3 text-sm">
            {email && <span className="hidden text-[var(--ink-3)] sm:inline">{email}</span>}
            <form action="/auth/signout" method="post"><button className="btn-ghost px-3 py-1.5">Keluar</button></form>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-5 py-12 md:py-16">
        <p className="text-[13px] font-medium text-[var(--brand)]">Selamat datang kembali</p>
        <h1 className="mt-1 text-[32px] font-semibold leading-tight tracking-tight md:text-[38px]">Pilih workspace</h1>
        <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-[var(--ink-3)]">Setiap workspace berisi tim karyawan AI, konten, dan percakapan untuk satu bisnis.</p>

        {tenants?.length ? (
          <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {tenants.map((t, i) => (
              <li key={t.slug}>
                <Link href={`/t/${t.slug}`}
                  className="group flex h-full flex-col rounded-2xl border border-[var(--brand-line)] bg-white p-5 shadow-[0_1px_2px_rgba(16,40,32,.04)] transition hover:-translate-y-0.5 hover:border-[#CFE3DF] hover:shadow-[0_10px_30px_rgba(16,40,32,.08)]">
                  <span className="grid h-11 w-11 place-items-center rounded-xl text-lg font-semibold text-white" style={{ background: TINTS[i % TINTS.length] }}>{t.name[0]}</span>
                  <span className="mt-4 text-[17px] font-semibold group-hover:text-[var(--brand)]">{t.name}</span>
                  <span className="text-[13px] text-[var(--ink-3)]">serahin.ai/t/{t.slug}</span>
                  <span className="mt-6 text-sm font-medium text-[var(--brand)]">Buka dashboard <span aria-hidden className="inline-block transition group-hover:translate-x-0.5">→</span></span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <div className="mt-8 rounded-2xl border border-dashed border-[#C9D3CE] bg-white p-10 text-center">
            <p className="text-lg font-semibold">Workspace Anda sedang disiapkan</p>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[var(--ink-3)]">Tim serahin menyiapkan workspace dan karyawan AI Anda. Undangan dikirim ke email ini; setelah diterima, workspace muncul di sini.</p>
          </div>
        )}
      </main>
    </div>
  );
}
