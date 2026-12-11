import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  if (code) {
    const supabase = await supabaseServer();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    // Join every workspace that invited this email (client team members).
    if (!error) await supabase.rpc("accept_invites");
  }
  return NextResponse.redirect(new URL("/", req.url));
}
