import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * Opens a generated video for a signed-in tenant member. The asset is read through RLS,
 * so only members of the asset's tenant get a row. Stored copies (tenant-files) get a
 * short-lived signed URL under the member's own session; until the copy lands, the
 * provider's temporary result link is used.
 */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "not found" }, { status: 404 });
  const supabase = await supabaseServer();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { data: asset } = await supabase.from("assets").select("provider, status, meta").eq("id", id).maybeSingle();
  if (!asset || asset.provider !== "apimart" || asset.status !== "ready") {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  const meta = (asset.meta ?? {}) as { storage_path?: string; source_url?: string };
  if (meta.storage_path) {
    const { data } = await supabase.storage.from("tenant-files").createSignedUrl(meta.storage_path, 3600);
    if (data?.signedUrl) return NextResponse.redirect(data.signedUrl, { headers: { "cache-control": "private, no-store" } });
  }
  if (meta.source_url && /^https:\/\//.test(meta.source_url)) {
    return NextResponse.redirect(meta.source_url, { headers: { "cache-control": "private, no-store" } });
  }
  return NextResponse.json({ error: "file not available" }, { status: 404 });
}
