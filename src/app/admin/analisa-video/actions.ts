"use server";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/admin/auth";
import { detectVideo } from "@/lib/video-analysis/detect";
import { runVideoAnalyses } from "@/lib/video-analysis/worker";

const BASE = "/admin/analisa-video";

/** Start the analysis right after the response so the owner does not wait for the next cron tick. */
function kick() {
  after(async () => {
    try { await runVideoAnalyses(Date.now() + 280_000); } catch (e) { console.error("video analysis", e); }
  });
}

export async function submitVideos(formData: FormData) {
  const { supabase } = await requireAdmin();
  const lines = String(formData.get("links") ?? "").split(/[\s,]+/).map((s) => s.trim()).filter(Boolean);
  const note = String(formData.get("note") ?? "").trim().slice(0, 1000);
  if (!lines.length) redirect(`${BASE}?e=${encodeURIComponent("Tempel minimal satu link video")}`);
  const found = lines.map(detectVideo);
  const bad = lines.filter((_, i) => !found[i]);
  const videos = [...new Map(found.filter((v) => v !== null).map((v) => [v.url, v])).values()].slice(0, 5);
  if (!videos.length) redirect(`${BASE}?e=${encodeURIComponent("Link belum dikenali. Pakai link YouTube, TikTok, atau Instagram Reels.")}`);
  const { error } = await supabase.from("video_analyses").insert(videos.map((v) => ({ url: v.url, platform: v.platform, note })));
  if (error) redirect(`${BASE}?e=${encodeURIComponent(error.message)}`);
  kick();
  revalidatePath(BASE);
  const msg = `${videos.length} video masuk antrean${bad.length ? `, ${bad.length} link dilewati karena bukan video YouTube/TikTok/Instagram` : ""}${lines.length - bad.length > 5 ? ", maksimal 5 sekali kirim" : ""}.`;
  redirect(`${BASE}?ok=${encodeURIComponent(msg)}`);
}

export async function setInsightStatus(analysisId: string, insightId: string, status: "baru" | "dipakai" | "diabaikan") {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.rpc("admin_set_video_insight_status", { p_insight: insightId, p_status: status });
  if (error) redirect(`${BASE}/${analysisId}?e=${encodeURIComponent(error.message)}`);
  revalidatePath(`${BASE}/${analysisId}`);
}

export async function applyInsightToKb(analysisId: string, insightId: string, formData: FormData) {
  const { supabase } = await requireAdmin();
  const tenant = String(formData.get("tenant") ?? "");
  if (!tenant) redirect(`${BASE}/${analysisId}?e=${encodeURIComponent("Pilih workspace tujuan dulu")}`);
  const { error } = await supabase.rpc("admin_apply_video_insight_kb", { p_insight: insightId, p_tenant: tenant });
  if (error) redirect(`${BASE}/${analysisId}?e=${encodeURIComponent(error.message)}`);
  revalidatePath(`${BASE}/${analysisId}`);
  redirect(`${BASE}/${analysisId}?ok=${encodeURIComponent("Masuk ke knowledge base workspace itu. Karyawan AI-nya mulai mempelajarinya.")}`);
}

/** Process what is already queued now, without waiting for the worker's next tick. */
export async function runQueue() {
  await requireAdmin();
  kick();
  redirect(`${BASE}?ok=${encodeURIComponent("Antrean sedang dianalisa. Halaman ini menyegarkan diri sampai selesai.")}`);
}
