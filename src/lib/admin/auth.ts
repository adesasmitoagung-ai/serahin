import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";

/**
 * Gate for Pusat Kendali (/admin). Only accounts in app.platform_admins pass; everyone else gets a
 * plain 404 so the page does not reveal itself. Every admin RPC checks the same thing in the database.
 */
export const requireAdmin = cache(async () => {
  const supabase = await supabaseServer();
  const { data } = await supabase.auth.getClaims();
  const sub = data?.claims?.sub;
  if (!sub) redirect("/login");
  const { data: ok } = await supabase.rpc("is_platform_admin");
  if (ok !== true) notFound();
  return { supabase, userId: sub };
});

/** For pages outside /admin that only show an admin link. Never throws. */
export async function isPlatformAdmin(): Promise<boolean> {
  const supabase = await supabaseServer();
  const { data } = await supabase.rpc("is_platform_admin");
  return data === true;
}

export const rupiah = (n: number | string | null | undefined) => `Rp${Math.round(Number(n ?? 0)).toLocaleString("id-ID")}`;
