"use server";
import { after } from "next/server";
import { requireTenant } from "@/lib/tenant";
import { revalidateWorkspace } from "@/lib/workspace/revalidate";
import { runWorker } from "@/lib/jobs/worker";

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
  const character = String(fd.get("character") ?? "");
  const { error } = await supabase.rpc("studio_submit", {
    p_tenant: tenant.id,
    p_goal: String(fd.get("goal") ?? ""),
    p_mode: String(fd.get("mode") ?? ""),
    p_kb_scope: fd.getAll("doc").map(String),
    p_duration: Number(fd.get("duration") ?? 30),
    p_platforms: fd.getAll("platform").map(String),
    p_character: character || null,
    p_brief: String(fd.get("brief") ?? "").trim().slice(0, 1000) || null,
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
