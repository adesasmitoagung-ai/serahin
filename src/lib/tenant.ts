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
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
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
