import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { fetchTextVideoContent } from "@/lib/video/snapgen";

export const dynamic = "force-dynamic";

/**
 * Streams a generated video to a signed-in tenant member. The asset is read through RLS,
 * so only members of the asset's tenant get a row; the provider key never reaches the browser.
 */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "not found" }, { status: 404 });
  const supabase = await supabaseServer();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { data: asset } = await supabase.from("assets").select("provider, provider_job_id, status, meta").eq("id", id).maybeSingle();
  if (!asset || asset.provider !== "snapgen" || asset.status !== "ready" || !asset.provider_job_id) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  const upstream = await fetchTextVideoContent(asset.provider_job_id).catch(() => null);
  if (!upstream) return NextResponse.json({ error: "provider" }, { status: 502 });
  if (!upstream.ok || !upstream.body) return NextResponse.json({ error: `provider ${upstream.status}` }, { status: 502 });
  return new NextResponse(upstream.body, {
    headers: {
      "content-type": upstream.headers.get("content-type") ?? "video/mp4",
      "cache-control": "private, max-age=3600",
      ...(upstream.headers.get("content-length") ? { "content-length": upstream.headers.get("content-length")! } : {}),
    },
  });
}
