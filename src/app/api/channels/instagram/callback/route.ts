import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { exchangeCode, InstagramError } from "@/lib/channels/instagram/api";
import { OAUTH_COOKIE, OAUTH_COOKIE_PATH, SLUG_RE, jadwalPath, ownerTenant } from "@/lib/channels/instagram/oauth";

export const dynamic = "force-dynamic";

const REFRESH_AFTER_DAYS = 30;

function sameState(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && x.length > 0 && timingSafeEqual(x, y);
}

/**
 * Redirect dari Instagram. State dicocokkan dengan cookie httpOnly dari langkah connect (anti-CSRF),
 * peran owner/admin diperiksa lagi, kode ditukar jadi token jangka panjang di server, lalu disimpan ke Vault
 * lewat RPC. Token tidak pernah dikirim ke browser atau ditulis ke log.
 */
export async function GET(req: NextRequest) {
  const raw = req.cookies.get(OAUTH_COOKIE)?.value ?? "";
  let saved: { s?: string; slug?: string } = {};
  try { saved = JSON.parse(raw); } catch { /* cookie hilang atau rusak */ }
  const slug = saved.slug && SLUG_RE.test(saved.slug) ? saved.slug : null;
  const back = (msg: string, ok = false) => {
    const res = NextResponse.redirect(new URL(slug ? jadwalPath(slug, { [ok ? "igok" : "ig"]: msg }) : "/", req.url));
    res.cookies.set(OAUTH_COOKIE, "", { path: OAUTH_COOKIE_PATH, maxAge: 0 });
    return res;
  };
  const q = req.nextUrl.searchParams;
  if (!slug || !sameState(q.get("state") ?? "", saved.s ?? "")) return back("Sesi menghubungkan Instagram kedaluwarsa. Ulangi dari tombol Hubungkan Instagram.");
  if (q.get("error")) return back("Login Instagram dibatalkan.");
  const code = q.get("code");
  if (!code) return back("Instagram tidak mengirim kode login. Ulangi sekali lagi.");

  const { supabase, user, tenant } = await ownerTenant(slug);
  if (!user) return back("Silakan login ke serahin dulu, lalu ulangi.");
  if (!tenant) return back("Hanya owner atau admin yang bisa menghubungkan Instagram.");

  try {
    const acc = await exchangeCode(code);
    if (!acc.accountId || !acc.username) return back("Akun Instagram tidak terbaca. Pastikan akun bertipe Business atau Creator.");
    const { data: channelId, error } = await supabase.rpc("connect_instagram_channel", {
      p_tenant: tenant.id, p_account_id: acc.accountId, p_username: acc.username,
      p_token: acc.token, p_expires_in: acc.expiresIn, p_scopes: acc.scopes,
    });
    if (error) return back(`Gagal menyimpan koneksi: ${error.message}`);
    // Token berlaku ±60 hari: worker memperpanjangnya sebelum habis, lalu menjadwalkan ulang dirinya.
    // Hubungkan ulang tidak menambah rantai perpanjangan kedua bila yang lama masih antre.
    const { count } = await supabase.from("jobs").select("id", { count: "exact", head: true }).eq("tenant_id", tenant.id)
      .eq("kind", "ig_token_refresh").eq("status", "queued").eq("payload->>channel_id", String(channelId));
    if (!count) {
      await supabase.from("jobs").insert({
        tenant_id: tenant.id, kind: "ig_token_refresh", payload: { channel_id: channelId },
        run_after: new Date(Date.now() + REFRESH_AFTER_DAYS * 86400_000).toISOString(),
      });
    }
    return back(`Instagram @${acc.username} terhubung.`, true);
  } catch (e) {
    const msg = e instanceof InstagramError ? e.message : "Instagram tidak bisa dihubungi sekarang. Coba lagi beberapa menit lagi.";
    console.error("instagram connect", msg);
    return back(msg);
  }
}
