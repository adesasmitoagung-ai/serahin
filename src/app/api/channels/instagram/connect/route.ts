import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { appCredentials, authorizeUrl } from "@/lib/channels/instagram/api";
import { OAUTH_COOKIE, OAUTH_COOKIE_PATH, SLUG_RE, jadwalPath, ownerTenant } from "@/lib/channels/instagram/oauth";

export const dynamic = "force-dynamic";

/** Tombol Hubungkan Instagram: hanya owner/admin workspace, lalu diarahkan ke login Instagram. */
export async function GET(req: NextRequest) {
  const slug = req.nextUrl.searchParams.get("slug") ?? "";
  if (!SLUG_RE.test(slug)) return NextResponse.json({ error: "not found" }, { status: 404 });
  const { user, tenant } = await ownerTenant(slug);
  if (!user) return NextResponse.redirect(new URL("/login", req.url));
  if (!tenant) return NextResponse.redirect(new URL(jadwalPath(slug, { ig: "Hanya owner atau admin yang bisa menghubungkan Instagram." }), req.url));
  const app = await appCredentials();
  if (!app) return NextResponse.redirect(new URL(jadwalPath(slug, { ig: "Instagram belum disiapkan tim serahin. Coba lagi nanti." }), req.url));
  const state = randomBytes(24).toString("hex");
  const res = NextResponse.redirect(authorizeUrl(app.id, state));
  res.cookies.set(OAUTH_COOKIE, JSON.stringify({ s: state, slug }), {
    httpOnly: true, secure: req.nextUrl.protocol === "https:", sameSite: "lax", maxAge: 600, path: OAUTH_COOKIE_PATH,
  });
  return res;
}
