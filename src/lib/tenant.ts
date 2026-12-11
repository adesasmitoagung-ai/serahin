import "server-only";
import { notFound, redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";

/**
 * Resolve the tenant for a request from the URL slug. Membership is enforced by RLS:
 * a user who is not a member simply cannot see the tenant row, so we 404.
 * The tenant id used for every write comes from here, never from form input.
 */
export async function requireTenant(slug: string) {
  const supabase = await supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: tenant } = await supabase.from("tenants").select("id, slug, name, code_prefix").eq("slug", slug).maybeSingle();
  if (!tenant) notFound();
  const { data: m } = await supabase.from("memberships").select("role").eq("tenant_id", tenant.id).eq("user_id", user.id).single();
  return { supabase, user, tenant, role: (m?.role ?? "editor") as "owner" | "admin" | "editor" | "approver" };
}
