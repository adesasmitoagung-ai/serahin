import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (list) => {
          list.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );
  // Refreshes the session cookie when needed; verifies the JWT locally (ES256 + JWKS), no Auth round trip.
  const { data } = await supabase.auth.getClaims();
  const user = data?.claims?.sub ?? null;
  const path = request.nextUrl.pathname;
  // "/" is the public landing page for visitors who are not signed in.
  if (!user && (path.startsWith("/t/") || path.startsWith("/onboarding") || path.startsWith("/admin"))) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api/).*)"],
};
