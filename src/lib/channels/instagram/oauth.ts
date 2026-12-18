import "server-only";
import { supabaseServer } from "@/lib/supabase/server";

/** Cookie sementara (10 menit) yang mengikat redirect OAuth ke browser dan workspace yang memulainya. */
export const OAUTH_COOKIE = "ig_oauth";
export const OAUTH_COOKIE_PATH = "/api/channels/instagram";
export const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,60}$/;

export const jadwalPath = (slug: string, q?: Record<string, string>) =>
  `/t/${slug}/kanal/akun${q ? `?${new URLSearchParams(q)}` : ""}`;

/**
 * Workspace dari slug untuk pengguna yang login, hanya bila perannya owner/admin.
 * Keanggotaan dibaca lewat RLS; tenant id untuk semua tulisan berasal dari sini, tidak dari input.
 */
export async function ownerTenant(slug: string) {
  const supabase = await supabaseServer();
  const { data } = await supabase.auth.getClaims();
  const sub = data?.claims?.sub as string | undefined;
  if (!sub) return { supabase, user: null, tenant: null } as const;
  const { data: t } = await supabase.from("tenants").select("id, slug, memberships!inner(role)")
    .eq("slug", slug).eq("memberships.user_id", sub).maybeSingle();
  const role = (t as { memberships?: { role: string }[] } | null)?.memberships?.[0]?.role;
  const ok = t && (role === "owner" || role === "admin");
  return { supabase, user: sub, tenant: ok ? { id: t.id as string, slug: t.slug as string } : null } as const;
}
