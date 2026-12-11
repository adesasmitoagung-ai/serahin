"use server";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireTenant } from "@/lib/tenant";
import { extractText } from "@/lib/kb/extract";
import { runWorker } from "@/lib/jobs/worker";

/** Kick the worker right after the response so the operator does not wait for cron. */
function kick() {
  after(async () => {
    try { await runWorker(4, 240_000); } catch (e) { console.error("worker", e); }
  });
}

async function enqueue(slug: string, kind: string, payload: Record<string, unknown>) {
  const { supabase, tenant } = await requireTenant(slug);
  const { error } = await supabase.from("jobs").insert({ tenant_id: tenant.id, kind, payload });
  if (error) throw new Error(error.message);
  kick();
}

export async function uploadKb(slug: string, formData: FormData) {
  const { supabase, tenant, user } = await requireTenant(slug);
  const file = formData.get("file") as File | null;
  const kind = String(formData.get("kind") ?? "book");
  if (!file || !file.size) redirect(`/t/${slug}/kb?e=${encodeURIComponent("Pilih file dulu")}`);
  let text = "";
  try {
    text = await extractText(file);
  } catch (e) {
    redirect(`/t/${slug}/kb?e=${encodeURIComponent((e as Error).message)}`);
  }
  // Keep the original file in tenant-scoped storage: "<tenant_id>/kb/<file>".
  await supabase.storage.from("tenant-files").upload(`${tenant.id}/kb/${Date.now()}-${file.name}`, file, { upsert: false });
  const { data: doc, error } = await supabase.from("kb_documents")
    .insert({ tenant_id: tenant.id, title: file.name, kind, content_text: text, created_by: user.id })
    .select("id").single();
  if (error) redirect(`/t/${slug}/kb?e=${encodeURIComponent(error.message)}`);
  await supabase.from("jobs").insert({ tenant_id: tenant.id, kind: "kb_embed", payload: { document_id: doc.id } });
  kick();
  revalidatePath(`/t/${slug}/kb`);
}

export async function runBookResearch(slug: string) {
  await enqueue(slug, "book_research", { chunks: 6 });
  revalidatePath(`/t/${slug}/riset`);
}
export async function runAutoResearch(slug: string) {
  await enqueue(slug, "research_harvest", {});
  revalidatePath(`/t/${slug}/riset`);
}
export async function submitViral(slug: string, formData: FormData) {
  await enqueue(slug, "viral_scout", { notes: String(formData.get("notes") ?? "").slice(0, 20000) });
  revalidatePath(`/t/${slug}/riset`);
}
export async function submitConversation(slug: string, formData: FormData) {
  await enqueue(slug, "conversation_miner", { transcript: String(formData.get("transcript") ?? "").slice(0, 30000) });
  revalidatePath(`/t/${slug}/riset`);
}
export async function planDay(slug: string, formData: FormData) {
  await enqueue(slug, "plan_day", { date: String(formData.get("date")) });
  revalidatePath(`/t/${slug}/rencana`);
}

export async function decide(slug: string, ids: string[], decision: "approved" | "rejected", note?: string) {
  const { supabase, tenant, user, role } = await requireTenant(slug);
  if (!["owner", "admin", "approver"].includes(role)) throw new Error("Hanya approver yang bisa memutuskan.");
  // Only items visible to this user in this tenant (RLS) are acted on.
  const { data: own } = await supabase.from("content_items").select("id").eq("tenant_id", tenant.id).in("id", ids);
  for (const { id } of own ?? []) {
    const { error } = await supabase.from("approvals").insert({ tenant_id: tenant.id, content_item_id: id, decision, note: note ?? null, approver: user.id });
    if (error) throw new Error(error.message);
    if (decision === "approved") {
      await supabase.from("content_items").update({ status: "approved", approved_by: user.id, approved_at: new Date().toISOString() })
        .eq("id", id).eq("tenant_id", tenant.id).eq("status", "pending_approval");
      await supabase.from("jobs").insert({ tenant_id: tenant.id, kind: "produce", payload: { item_id: id } });
    } else {
      // Rejection with a note sends the item back to the scriptwriter.
      const { data: item } = await supabase.from("content_items").select("revision").eq("id", id).single();
      await supabase.from("content_items").update({ status: note ? "scripting" : "rejected", reject_note: note ?? null, revision: (item?.revision ?? 0) + 1 })
        .eq("id", id).eq("tenant_id", tenant.id);
      if (note) await supabase.from("jobs").insert({ tenant_id: tenant.id, kind: "write_script", payload: { item_id: id } });
    }
  }
  kick();
  revalidatePath(`/t/${slug}/approval`);
}
export async function approveOne(slug: string, id: string) { await decide(slug, [id], "approved"); }
export async function rejectOne(slug: string, id: string, formData: FormData) {
  await decide(slug, [id], "rejected", String(formData.get("note") ?? "").trim() || undefined);
}
export async function approveAllPassing(slug: string) {
  const { supabase, tenant } = await requireTenant(slug);
  const { data } = await supabase.from("content_items").select("id, qc").eq("tenant_id", tenant.id).eq("status", "pending_approval");
  const ids = (data ?? []).filter((r) => (r.qc as { pass?: boolean } | null)?.pass).map((r) => r.id);
  if (ids.length) await decide(slug, ids, "approved");
}

export async function attachManualAsset(slug: string, assetId: string, formData: FormData) {
  const { supabase, tenant } = await requireTenant(slug);
  const url = String(formData.get("url") ?? "").trim();
  if (!/^https?:\/\//.test(url)) throw new Error("URL tidak valid");
  const { data: asset } = await supabase.from("assets").update({ url, status: "ready" })
    .eq("id", assetId).eq("tenant_id", tenant.id).select("content_item_id").single();
  if (asset) {
    await supabase.from("content_items").update({ status: "ready" }).eq("id", asset.content_item_id);
    await supabase.from("jobs").insert({ tenant_id: tenant.id, kind: "build_publications", payload: { item_id: asset.content_item_id } });
    kick();
  }
  revalidatePath(`/t/${slug}/produksi`);
}

export async function markScheduled(slug: string, ids: string[]) {
  const { supabase, tenant } = await requireTenant(slug);
  await supabase.from("publications").update({ status: "scheduled" }).in("id", ids).eq("tenant_id", tenant.id);
  revalidatePath(`/t/${slug}/jadwal`);
}
export async function markPublished(slug: string, id: string, formData: FormData) {
  const { supabase, tenant } = await requireTenant(slug);
  const ext = String(formData.get("external") ?? "").trim() || null;
  const { data: pub } = await supabase.from("publications").update({ status: "published", external_post_id: ext })
    .eq("id", id).eq("tenant_id", tenant.id).select("content_item_id").single();
  if (pub) await supabase.from("content_items").update({ status: "published" }).eq("id", pub.content_item_id);
  revalidatePath(`/t/${slug}/jadwal`);
}

export async function saveConfig(slug: string, formData: FormData) {
  const { supabase, tenant, role } = await requireTenant(slug);
  if (!["owner", "admin"].includes(role)) throw new Error("Hanya owner/admin.");
  const patch: Record<string, unknown> = {};
  for (const key of ["voice", "offer", "approval_policy", "quotas", "slots", "avatar", "ai", "research"]) {
    const raw = String(formData.get(key) ?? "");
    try {
      patch[key] = JSON.parse(raw);
    } catch {
      redirect(`/t/${slug}/pengaturan?e=${encodeURIComponent(`JSON tidak valid di "${key}"`)}`);
    }
  }
  patch.ai_label_text = String(formData.get("ai_label_text") ?? "");
  patch.timezone = String(formData.get("timezone") ?? "Asia/Jakarta");
  const { error } = await supabase.from("tenant_config").update(patch).eq("tenant_id", tenant.id);
  redirect(`/t/${slug}/pengaturan?${error ? `e=${encodeURIComponent(error.message)}` : "ok=1"}`);
}

export async function runWorkerNow(slug: string) {
  await requireTenant(slug);
  kick();
  revalidatePath(`/t/${slug}`);
}
