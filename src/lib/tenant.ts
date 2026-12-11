import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";

/**
 * Resolve the tenant for a request from the URL slug. Membership is enforced by RLS:
 * a user who is not a member simply cannot see the tenant row, so we 404.
 * The tenant id used for every write comes from here, never from form input.
 * Wrapped in React `cache` so the layout and the page share one lookup per request.
 */
export const requireTenant = cache(async (slug: string) => {
  const supabase = await supabaseServer();
  // getClaims verifies the ES256 JWT locally against the cached JWKS: no network call to Auth.
  const { data } = await supabase.auth.getClaims();
  const sub = data?.claims?.sub;
  if (!sub) redirect("/login");
  const user = { id: sub, email: (data?.claims?.email as string | undefined) ?? null };
  const { data: tenant } = await supabase
    .from("tenants")
    .select("id, slug, name, code_prefix, memberships!inner(role)")
    .eq("slug", slug)
    .eq("memberships.user_id", user.id)
    .maybeSingle();
  if (!tenant) notFound();
  const { memberships, ...t } = tenant as typeof tenant & { memberships: { role: string }[] };
  const role = (memberships?.[0]?.role ?? "editor") as "owner" | "admin" | "editor" | "approver";
  return { supabase, user, tenant: t, role };
});
