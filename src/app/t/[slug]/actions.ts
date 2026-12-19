"use server";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { requireTenant } from "@/lib/tenant";
import { revalidateWorkspace, workspaceBase } from "@/lib/workspace/revalidate";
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
  if (!file || !file.size) redirect(`${workspaceBase(formData, slug)}/kb?e=${encodeURIComponent("Pilih file dulu")}`);
  let text = "";
  try {
    text = await extractText(file);
  } catch (e) {
    redirect(`${workspaceBase(formData, slug)}/kb?e=${encodeURIComponent((e as Error).message)}`);
  }
  // Keep the original file in tenant-scoped storage: "<tenant_id>/kb/<file>".
  await supabase.storage.from("tenant-files").upload(`${tenant.id}/kb/${Date.now()}-${file.name}`, file, { upsert: false });
  const { data: doc, error } = await supabase.from("kb_documents")
    .insert({ tenant_id: tenant.id, title: file.name, kind, content_text: text, created_by: user.id })
    .select("id").single();
  if (error) redirect(`${workspaceBase(formData, slug)}/kb?e=${encodeURIComponent(error.message)}`);
  await supabase.from("jobs").insert({ tenant_id: tenant.id, kind: "kb_embed", payload: { document_id: doc.id } });
  kick();
  revalidateWorkspace(slug, "kb");
}

export async function runBookResearch(slug: string) {
  await enqueue(slug, "book_research", { chunks: 6 });
  revalidateWorkspace(slug, "riset");
}
export async function runAutoResearch(slug: string) {
  await enqueue(slug, "research_harvest", {});
  revalidateWorkspace(slug, "riset");
}
export async function submitViral(slug: string, formData: FormData) {
  await enqueue(slug, "viral_scout", { notes: String(formData.get("notes") ?? "").slice(0, 20000) });
  revalidateWorkspace(slug, "riset");
}
export async function submitConversation(slug: string, formData: FormData) {
  await enqueue(slug, "conversation_miner", { transcript: String(formData.get("transcript") ?? "").slice(0, 30000) });
  revalidateWorkspace(slug, "riset");
}
export async function planDay(slug: string, formData: FormData) {
  await enqueue(slug, "plan_day", { date: String(formData.get("date")) });
  revalidateWorkspace(slug, "kanal", "layout");
}

export async function decide(slug: string, ids: string[], decision: "approved" | "rejected", note?: string) {
  const { supabase, tenant, user, role } = await requireTenant(slug);
  if (!["owner", "admin", "approver"].includes(role)) throw new Error("Hanya approver yang bisa memutuskan.");
  // Only items visible to this user in this tenant (RLS) and still waiting are acted on.
  const { data: own } = await supabase.from("content_items").select("id, revision").eq("tenant_id", tenant.id)
    .eq("status", "pending_approval").in("id", ids);
  const rows = own ?? [];
  if (!rows.length) return;
  const { error } = await supabase.from("approvals")
    .insert(rows.map(({ id }) => ({ tenant_id: tenant.id, content_item_id: id, decision, note: note ?? null, approver: user.id })));
  if (error) throw new Error(error.message);
  const okIds = rows.map((r) => r.id);
  if (decision === "approved") {
    await Promise.all([
      supabase.from("content_items").update({ status: "approved", approved_by: user.id, approved_at: new Date().toISOString() })
        .eq("tenant_id", tenant.id).eq("status", "pending_approval").in("id", okIds),
      supabase.from("jobs").insert(okIds.map((id) => ({ tenant_id: tenant.id, kind: "produce", payload: { item_id: id } }))),
    ]);
  } else {
    // Rejection with a note sends the item back to the scriptwriter.
    for (const r of rows) {
      await supabase.from("content_items").update({ status: note ? "scripting" : "rejected", reject_note: note ?? null, revision: (r.revision ?? 0) + 1 })
        .eq("id", r.id).eq("tenant_id", tenant.id);
    }
    if (note) await supabase.from("jobs").insert(okIds.map((id) => ({ tenant_id: tenant.id, kind: "write_script", payload: { item_id: id } })));
  }
  kick();
  revalidateWorkspace(slug, "approval");
  revalidateWorkspace(slug, "produksi");
}

export async function rerenderVisuals(slug: string, id: string) {
  const { supabase, tenant, role } = await requireTenant(slug);
  if (!["owner", "admin", "approver"].includes(role)) throw new Error("Hanya pemilik atau approver.");
  const { data: item } = await supabase.from("content_items").select("id").eq("tenant_id", tenant.id).eq("id", id).single();
  if (!item) return;
  await supabase.from("jobs").insert({ tenant_id: tenant.id, kind: "render_visuals", payload: { item_id: id, force: true } });
  kick();
  revalidateWorkspace(slug, "approval");
  revalidateWorkspace(slug, "produksi");
}

/** Video AI: pilih ukuran sebelum disetujui (9:16 untuk HP, 16:9 untuk layar lebar). Tidak memakai kredit. */
export async function setVideoAspect(slug: string, id: string, formData: FormData) {
  const { supabase, tenant, role } = await requireTenant(slug);
  if (!["owner", "admin", "approver"].includes(role)) throw new Error("Hanya pemilik atau approver.");
  const aspect = String(formData.get("aspect")) === "16:9" ? "16:9" : "9:16";
  const { data: item } = await supabase.from("content_items").select("id, script").eq("tenant_id", tenant.id).eq("id", id)
    .eq("format", "video_ai").eq("status", "pending_approval").single();
  if (!item) return;
  const { error } = await supabase.from("content_items").update({ script: { ...((item.script as Record<string, unknown>) ?? {}), aspect } })
    .eq("tenant_id", tenant.id).eq("id", id).eq("status", "pending_approval");
  if (error) throw new Error(error.message);
  revalidateWorkspace(slug, "approval");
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

const UUID = /^[0-9a-f-]{36}$/;
const pickedIds = (fd: FormData) => [...new Set(fd.getAll("id").map(String).filter((x) => UUID.test(x)))].slice(0, 100);
/** Galeri Studio: setujui atau tolak banyak konten sekaligus (yang dicentang). */
export async function approveSelected(slug: string, fd: FormData) {
  const ids = pickedIds(fd);
  if (ids.length) await decide(slug, ids, "approved");
}
export async function rejectSelected(slug: string, fd: FormData) {
  const ids = pickedIds(fd);
  if (ids.length) await decide(slug, ids, "rejected");
}
/** Tolak tanpa revisi (catatan kosong = konten ditutup, tidak ditulis ulang). */
export async function dropOne(slug: string, id: string) { await decide(slug, [id], "rejected"); }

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
  revalidateWorkspace(slug, "produksi");
}

export async function markScheduled(slug: string, ids: string[]) {
  const { supabase, tenant, role } = await requireTenant(slug);
  await supabase.from("publications").update({ status: "scheduled" }).in("id", ids).eq("tenant_id", tenant.id);
  // Posting otomatis ke Instagram hanya diantrikan oleh owner/admin/approver dan hanya bila akun terhubung lewat API.
  // Worker tetap memeriksa ulang persetujuan konten sebelum mengirim apa pun ke Instagram.
  if (["owner", "admin", "approver"].includes(role)) await queueInstagram(supabase, tenant.id, ids);
  revalidateWorkspace(slug, "kanal", "layout");
}

type Db = Awaited<ReturnType<typeof requireTenant>>["supabase"];
async function queueInstagram(supabase: Db, tenantId: string, ids: string[]) {
  const { data: ch } = await supabase.from("channels").select("id").eq("tenant_id", tenantId).eq("platform", "instagram")
    .eq("publish_via", "api").eq("status", "active").order("connected_at", { ascending: false }).limit(1).maybeSingle();
  if (!ch || !ids.length) return 0;
  const { data: pubs } = await supabase.from("publications").select("id, scheduled_at").eq("tenant_id", tenantId)
    .eq("platform", "instagram").eq("status", "scheduled").in("id", ids)
    .or("publish_state.is.null,publish_state.eq.error");
  const rows = pubs ?? [];
  if (!rows.length) return 0;
  await supabase.from("publications").update({ channel_id: ch.id, publish_state: "queued", publish_error: null, ig_container_id: null })
    .eq("tenant_id", tenantId).in("id", rows.map((p) => p.id));
  const now = Date.now();
  await supabase.from("jobs").insert(rows.map((p) => ({
    tenant_id: tenantId, kind: "ig_publish", payload: { publication_id: p.id },
    run_after: p.scheduled_at && Date.parse(p.scheduled_at) > now ? p.scheduled_at : new Date(now).toISOString(),
  })));
  kick();
  return rows.length;
}

/** Ulangi posting Instagram yang gagal (mis. setelah akun dihubungkan ulang). */
export async function retryInstagram(slug: string, id: string) {
  const { supabase, tenant, role } = await requireTenant(slug);
  if (!["owner", "admin", "approver"].includes(role)) throw new Error("Hanya pemilik, admin, atau approver.");
  await supabase.from("publications").update({ status: "scheduled" }).eq("tenant_id", tenant.id).eq("id", id)
    .eq("platform", "instagram").eq("status", "failed");
  await queueInstagram(supabase, tenant.id, [id]);
  revalidateWorkspace(slug, "kanal", "layout");
}

/** Putuskan akun Instagram: token dihapus dari Vault, posting yang menunggu kembali ke alur manual. */
export async function disconnectInstagram(slug: string, channelId: string) {
  const { supabase, role } = await requireTenant(slug);
  if (!["owner", "admin"].includes(role)) throw new Error("Hanya owner atau admin.");
  const { error } = await supabase.rpc("disconnect_channel", { p_channel: channelId });
  if (error) throw new Error(error.message);
  revalidateWorkspace(slug, "kanal", "layout");
}
export async function markPublished(slug: string, id: string, formData: FormData) {
  const { supabase, tenant } = await requireTenant(slug);
  const ext = String(formData.get("external") ?? "").trim() || null;
  const { data: pub } = await supabase.from("publications").update({ status: "published", external_post_id: ext })
    .eq("id", id).eq("tenant_id", tenant.id).select("content_item_id").single();
  if (pub) await supabase.from("content_items").update({ status: "published" }).eq("id", pub.content_item_id);
  revalidateWorkspace(slug, "kanal", "layout");
}

export async function saveConfig(slug: string, formData: FormData) {
  const { supabase, tenant, role } = await requireTenant(slug);
  if (!["owner", "admin"].includes(role)) throw new Error("Hanya owner/admin.");
  const patch: Record<string, unknown> = {};
  // quotas, ai, avatar and research belong to the serahin team (Pusat Kendali); the database refuses them here.
  for (const key of ["voice", "offer", "approval_policy", "slots"]) {
    const raw = String(formData.get(key) ?? "");
    try {
      patch[key] = JSON.parse(raw);
    } catch {
      redirect(`${workspaceBase(formData, slug)}/pengaturan?e=${encodeURIComponent(`JSON tidak valid di "${key}"`)}`);
    }
  }
  patch.timezone = String(formData.get("timezone") ?? "Asia/Jakarta");
  const { error } = await supabase.from("tenant_config").update(patch).eq("tenant_id", tenant.id);
  redirect(`${workspaceBase(formData, slug)}/pengaturan?${error ? `e=${encodeURIComponent(error.message)}` : "ok=1"}`);
}

export async function runWorkerNow(slug: string) {
  await requireTenant(slug);
  kick();
  revalidateWorkspace(slug);
}

const AGENT_IDS = new Set(["laras", "bima", "nadia", "arif", "sekar", "tari", "dimas", "yoga", "rani", "fajar", "citra", "wulan", "reza", "twin"]);

/** A client instruction to one AI employee. The strategist reads open briefs when planning. */
export async function sendBrief(slug: string, formData: FormData): Promise<{ ok: boolean; error?: string }> {
  const { supabase, tenant, user } = await requireTenant(slug);
  const agent = String(formData.get("agent") ?? "");
  const body = String(formData.get("body") ?? "").trim().slice(0, 2000);
  if (!AGENT_IDS.has(agent) || !body) return { ok: false, error: "Arahan kosong." };
  const { error } = await supabase.from("briefs").insert({ tenant_id: tenant.id, agent, body, created_by: user.id });
  if (error) return { ok: false, error: "Arahan belum tersimpan. Coba lagi." };
  revalidateWorkspace(slug);
  return { ok: true };
}

/** Workspace look: preset, colours, display name, launch date, author photo. */
export async function saveBranding(slug: string, formData: FormData) {
  const { supabase, tenant, role } = await requireTenant(slug);
  if (!["owner", "admin"].includes(role)) redirect(`${workspaceBase(formData, slug)}/pengaturan?e=${encodeURIComponent("Hanya pemilik/admin yang bisa mengubah tampilan.")}`);
  const { isHex, PRESETS } = await import("@/lib/theme");
  const { data: cur } = await supabase.from("tenant_config").select("branding").eq("tenant_id", tenant.id).single();
  const b: Record<string, unknown> = { ...((cur?.branding as Record<string, unknown>) ?? {}) };
  const preset = String(formData.get("preset") ?? "");
  if (PRESETS.some((p) => p.id === preset)) b.preset = preset;
  for (const k of ["primary", "accent", "ground"]) {
    const v = String(formData.get(k) ?? "");
    if (isHex(v)) b[k] = v.toLowerCase();
  }
  b.display_name = String(formData.get("display_name") ?? "").trim().slice(0, 60);
  const launch = String(formData.get("launch_date") ?? "");
  b.launch_date = /^\d{4}-\d{2}-\d{2}$/.test(launch) ? launch : null;
  b.launch_label = String(formData.get("launch_label") ?? "").trim().slice(0, 60);
  const { isBusinessKind } = await import("@/lib/workspace/vocab");
  const business = formData.get("business");
  if (isBusinessKind(business)) b.business = business;

  const photo = formData.get("author_photo") as File | null;
  if (photo && photo.size) {
    if (!["image/jpeg", "image/png", "image/webp"].includes(photo.type) || photo.size > 3_000_000)
      redirect(`${workspaceBase(formData, slug)}/pengaturan?e=${encodeURIComponent("Foto harus JPG/PNG/WebP dan maksimal 3 MB.")}`);
    const path = `${tenant.id}/branding/author-${Date.now()}.${photo.type.split("/")[1]}`;
    const up = await supabase.storage.from("tenant-files").upload(path, photo, { contentType: photo.type, upsert: false });
    if (up.error) redirect(`${workspaceBase(formData, slug)}/pengaturan?e=${encodeURIComponent("Foto belum terunggah: " + up.error.message)}`);
    // Long-lived signed URL stored with the config: no per-request signing on the hot path.
    const signed = await supabase.storage.from("tenant-files").createSignedUrl(path, 60 * 60 * 24 * 365);
    if (signed.data?.signedUrl) { b.author_photo_path = path; b.author_photo_url = signed.data.signedUrl; }
  }
  const { error } = await supabase.from("tenant_config").update({ branding: b }).eq("tenant_id", tenant.id);
  revalidateWorkspace(slug, "", "layout");
  redirect(`${workspaceBase(formData, slug)}/pengaturan?${error ? `e=${encodeURIComponent(error.message)}` : "ok=1"}`);
}
