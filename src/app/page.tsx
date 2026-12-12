import Link from "next/link";
import { supabaseServer } from "@/lib/supabase/server";
import { Landing } from "@/components/landing/landing";

export default async function Home({ searchParams }: { searchParams: Promise<{ v?: string }> }) {
  const supabase = await supabaseServer();
  const { data: claimsData } = await supabase.auth.getClaims();
  const user = claimsData?.claims?.sub ? { id: claimsData.claims.sub } : null;
  if (!user) {
    // Public landing page. ?v=ai or ?v=sdm switches the hero headline for ad tests.
    const { v } = await searchParams;
    return <Landing variant={v === "ai" || v === "sdm" ? v : "gabungan"} />;
  }
  let { data: tenants } = await supabase.from("tenants").select("slug, name").order("name");
  if (!tenants?.length) {
    // Invited before their first login via another path: join now.
    const { data: joined } = await supabase.rpc("accept_invites");
    if (joined) ({ data: tenants } = await supabase.from("tenants").select("slug, name").order("name"));
  }
  return (
    <main className="mx-auto mt-16 max-w-lg space-y-4 p-4">
      <h1 className="text-xl font-semibold">Workspace Anda</h1>
      <ul className="divide-y rounded-xl border border-neutral-200 bg-white">
        {(tenants ?? []).map((t) => (
          <li key={t.slug}><Link href={`/t/${t.slug}`} className="block p-4 hover:bg-neutral-50">{t.name}</Link></li>
        ))}
        {!tenants?.length && <li className="p-4 text-sm text-neutral-500">Belum ada workspace.</li>}
      </ul>
      <Link href="/onboarding" className="btn inline-block">+ Tenant baru</Link>
    </main>
  );
}
