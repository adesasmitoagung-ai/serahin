"use server";
import { after } from "next/server";
import { requireTenant } from "@/lib/tenant";
import { revalidateWorkspace } from "@/lib/workspace/revalidate";
import { runWorker } from "@/lib/jobs/worker";
import { composeBrief } from "@/lib/studio/presets";

/** Studio Video: semua langkah lewat RPC (job Studio tidak bisa dibuat langsung dari klien). */
type State = { ok: boolean; msg?: string; at?: number };
const done = (ok: boolean, msg: string): State => ({ ok, msg, at: Date.now() });

function kick() {
  after(async () => {
    try { await runWorker(4, 240_000); } catch (e) { console.error("worker", e); }
  });
}
const refresh = (slug: string) => { revalidateWorkspace(slug, "produksi/buat"); revalidateWorkspace(slug, "produksi"); revalidateWorkspace(slug, "approval"); };

export async function studioSubmit(slug: string, _prev: State, fd: FormData): Promise<State> {
  const { supabase, tenant } = await requireTenant(slug);
  const { data: cfg } = await supabase.from("tenant_config").select("branding").eq("tenant_id", tenant.id).maybeSingle();
  const productName = String((cfg?.branding as { product_label?: string } | null)?.product_label ?? "");
  const character = String(fd.get("character") ?? "");
  const mode = String(fd.get("mode") ?? "");
  // Strategi, tipe hook, pola potongan, gaya, dan CTA dari wizard dirangkai jadi arahan untuk Arif dan Sekar.
  const f = (k: string) => String(fd.get(k) ?? "");
  const brief = composeBrief({ product: f("product"), productName, strategy: f("strategy"), hook: f("hook"), pattern: f("pattern"), tone: f("tone"), cta: f("cta"), brief: f("brief") });
  if (mode === "foto") {
    // Video dari foto: foto wajib milik tenant ini (dicek lagi di RPC studio_submit_foto).
    const photos = fd.getAll("photo").map(String).filter((x) => /^[0-9a-f-]{36}$/.test(x)).slice(0, 10);
    if (!photos.length) return done(false, "Pilih minimal satu foto dari Perpustakaan aset.");
    const { error } = await supabase.rpc("studio_submit_foto", {
      p_tenant: tenant.id,
      p_goal: String(fd.get("goal") ?? ""),
      p_photos: photos,
      p_kb_scope: fd.getAll("doc").map(String),
      p_duration: Number(fd.get("duration") ?? 30),
      p_platforms: fd.getAll("platform").map(String),
      p_character: character || null,
      p_brief: brief,
    });
    if (error) return done(false, error.message);
    kick();
    refresh(slug);
    return done(true, "Arif sedang menyiapkan 3 angle untuk video dari foto Anda. Hasilnya muncul di atas dalam 1–2 menit.");
  }
  const { error } = await supabase.rpc("studio_submit", {
    p_tenant: tenant.id,
    p_goal: String(fd.get("goal") ?? ""),
    p_mode: mode,
    p_kb_scope: fd.getAll("doc").map(String),
    p_duration: Number(fd.get("duration") ?? 30),
    p_platforms: fd.getAll("platform").map(String),
    p_character: character || null,
    p_brief: brief,
  });
  if (error) return done(false, error.message);
  kick();
  refresh(slug);
  return done(true, "Arif sedang menyiapkan 3 angle. Hasilnya muncul di atas dalam 1–2 menit.");
}

export async function pickAngle(slug: string, id: string, index: number) {
  const { supabase } = await requireTenant(slug);
  const { error } = await supabase.rpc("studio_pick_angle", { p_item: id, p_index: index });
  if (error) throw new Error(error.message);
  kick();
  refresh(slug);
}

export async function allowCost(slug: string, id: string) {
  const { supabase } = await requireTenant(slug);
  const { error } = await supabase.rpc("studio_allow_cost", { p_item: id });
  if (error) throw new Error(error.message);
  refresh(slug);
}

/** Revisi per scene: Sekar menulis ulang satu scene saja (RPC studio_revise_scene, hanya approver tenant ini). */
export async function reviseScene(slug: string, id: string, index: number, fd: FormData) {
  const { supabase } = await requireTenant(slug);
  const { error } = await supabase.rpc("studio_revise_scene", {
    p_item: id, p_scene: index, p_note: String(fd.get("note") ?? "").trim().slice(0, 500),
  });
  if (error) throw new Error(error.message);
  kick();
  refresh(slug);
}

/** Lolos otomatis: owner/admin memilih ambang skor cek Tari (80–100) atau mematikannya. */
export async function setAutoApprove(slug: string, fd: FormData) {
  const { supabase, tenant } = await requireTenant(slug);
  const raw = String(fd.get("score") ?? "");
  const score = raw === "" || raw === "off" ? null : Number(raw);
  if (score != null && (!Number.isInteger(score) || score < 80 || score > 100)) throw new Error("Ambang lolos otomatis 80–100.");
  const { error } = await supabase.rpc("set_auto_approve", { p_tenant: tenant.id, p_score: score });
  if (error) throw new Error(error.message);
  refresh(slug);
}
