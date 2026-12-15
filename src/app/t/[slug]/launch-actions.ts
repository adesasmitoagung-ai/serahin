"use server";
import { requireTenant } from "@/lib/tenant";
import { revalidateWorkspace } from "@/lib/workspace/revalidate";
import { getPlaybook, normPhone } from "@/lib/playbooks";

export type FormState = { ok: boolean; msg?: string; at?: number };

const SEGMENTS = new Set(["wa_list", "rsvp", "arc", "media", "creator", "podcast", "community", "corporate"]);
const STATUSES = new Set(["new", "confirmed", "invited", "sent", "read", "reviewed", "checked_in", "signed", "contacted", "deal", "lost", "proposed", "scheduled", "done"]);

/** Save one group of intake answers. Any member of the client's team may answer. */
export async function saveAnswers(slug: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const { supabase, tenant, user, role } = await requireTenant(slug);
  const pb = getPlaybook();
  const group = String(fd.get("group") ?? "");
  const qs = pb.questions.filter((q) => q.group === group);
  if (!qs.length) return { ok: false, msg: "Kelompok pertanyaan tidak dikenal." };
  const rows: { tenant_id: string; question_key: string; answer: string; answered_by: string }[] = [];
  for (const q of qs) {
    if (!fd.has(q.key) && q.type !== "multi") continue;
    let v = q.type === "multi" ? fd.getAll(q.key).map(String).join(", ") : String(fd.get(q.key) ?? "");
    v = v.trim().slice(0, 8000);
    if (q.type === "phone" && v) {
      const p = normPhone(v);
      if (!p) return { ok: false, msg: `Nomor di "${q.label}" belum valid.` };
      v = p;
    }
    if ((q.type === "money" || q.type === "number") && v) v = v.replace(/[^0-9]/g, "");
    rows.push({ tenant_id: tenant.id, question_key: q.key, answer: v, answered_by: user.id });
  }
  const { error } = await supabase.from("intake_answers").upsert(rows, { onConflict: "tenant_id,question_key" });
  if (error) return { ok: false, msg: "Belum tersimpan. Coba lagi." };

  // Feed answers into the AI employees' config so content and WA replies use them right away.
  if (["owner", "admin"].includes(role)) {
    const a = Object.fromEntries(rows.map((r) => [r.question_key, r.answer]));
    const { data: cfg } = await supabase.from("tenant_config").select("offer, branding").eq("tenant_id", tenant.id).single();
    const offer = { ...((cfg?.offer as Record<string, unknown>) ?? {}) };
    const branding = { ...((cfg?.branding as Record<string, unknown>) ?? {}) };
    if (a.wa_number) offer.wa_number = a.wa_number;
    if (a.book_price) offer.price = Number(a.book_price);
    if (a.book_preorder_price) offer.promo_price = Number(a.book_preorder_price);
    if (a.sales_links) offer.buy_url = a.sales_links.split(/\s+/).find((l) => /^https?:\/\//.test(l)) ?? offer.buy_url;
    if (a.preorder_bonus) offer.bonus = a.preorder_bonus;
    if (a.event_date && /^\d{4}-\d{2}-\d{2}$/.test(a.event_date)) branding.launch_date = a.event_date;
    await supabase.from("tenant_config").update({ offer, branding }).eq("tenant_id", tenant.id);
  }
  revalidateWorkspace(slug, "", "layout");
  return { ok: true, msg: "Tersimpan. Tim AI langsung memakai jawaban ini.", at: Date.now() };
}

export async function toggleStep(slug: string, key: string, done: boolean) {
  const { supabase, tenant, user } = await requireTenant(slug);
  if (!getPlaybook().steps.some((s) => s.key === key)) return;
  if (done) await supabase.from("playbook_progress").upsert({ tenant_id: tenant.id, step_key: key, done: true, done_by: user.id });
  else await supabase.from("playbook_progress").delete().eq("tenant_id", tenant.id).eq("step_key", key);
  revalidateWorkspace(slug, "launch");
}

export async function addContact(slug: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const { supabase, tenant, user } = await requireTenant(slug);
  const segment = String(fd.get("segment") ?? "");
  const name = String(fd.get("name") ?? "").trim().slice(0, 120);
  const rawPhone = String(fd.get("phone") ?? "").trim();
  const phone = rawPhone ? normPhone(rawPhone) : null;
  if (!SEGMENTS.has(segment) || !name) return { ok: false, msg: "Nama wajib diisi." };
  if (rawPhone && !phone) return { ok: false, msg: "Nomor WhatsApp belum valid." };
  const status = segment === "arc" ? "invited" : segment === "rsvp" ? "confirmed" : segment === "community" ? "proposed" : "new";
  const { error } = await supabase.from("contacts").insert({
    tenant_id: tenant.id, segment, status, name, phone,
    email: String(fd.get("email") ?? "").trim().slice(0, 200) || null,
    note: String(fd.get("note") ?? "").trim().slice(0, 2000) || null,
    wa_optin: segment === "wa_list" || fd.get("wa_optin") === "on",
    source: "manual", created_by: user.id,
  });
  if (error) return { ok: false, msg: error.code === "23505" ? "Nomor ini sudah ada di daftar." : "Belum tersimpan." };
  revalidateWorkspace(slug, "", "layout");
  return { ok: true, msg: `${name} ditambahkan.`, at: Date.now() };
}

export async function updateContact(slug: string, id: string, fd: FormData) {
  const { supabase, tenant } = await requireTenant(slug);
  const patch: Record<string, unknown> = {};
  const status = String(fd.get("status") ?? "");
  if (STATUSES.has(status)) patch.status = status;
  if (fd.has("rating")) { const r = Number(fd.get("rating")); patch.rating = r >= 1 && r <= 5 ? r : null; }
  if (fd.has("quote")) patch.quote = String(fd.get("quote")).trim().slice(0, 1000) || null;
  if (fd.has("review_url")) { const u = String(fd.get("review_url")).trim(); patch.review_url = /^https?:\/\//.test(u) ? u.slice(0, 500) : null; }
  if (patch.quote && !patch.status) patch.status = "reviewed";
  await supabase.from("contacts").update(patch).eq("tenant_id", tenant.id).eq("id", id);
  revalidateWorkspace(slug, "", "layout");
}

export async function deleteContact(slug: string, id: string) {
  const { supabase, tenant } = await requireTenant(slug);
  await supabase.from("contacts").delete().eq("tenant_id", tenant.id).eq("id", id);
  revalidateWorkspace(slug, "", "layout");
}

export async function checkIn(slug: string, id: string) {
  const { supabase } = await requireTenant(slug);
  await supabase.rpc("event_checkin", { p_contact: id });
  revalidateWorkspace(slug, "launch");
}
export async function markSigned(slug: string, id: string) {
  const { supabase, tenant } = await requireTenant(slug);
  await supabase.from("contacts").update({ status: "signed" }).eq("tenant_id", tenant.id).eq("id", id);
  revalidateWorkspace(slug, "launch");
}

/** Walk-in guest on event day: register + queue number in one tap. */
export async function walkIn(slug: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const { supabase, tenant, user } = await requireTenant(slug);
  const name = String(fd.get("name") ?? "").trim().slice(0, 120);
  const raw = String(fd.get("phone") ?? "").trim();
  const phone = raw ? normPhone(raw) : null;
  if (!name) return { ok: false, msg: "Nama wajib diisi." };
  if (raw && !phone) return { ok: false, msg: "Nomor belum valid." };
  const { data, error } = await supabase.from("contacts").insert({
    tenant_id: tenant.id, segment: "rsvp", status: "confirmed", name, phone, source: "walk_in", created_by: user.id,
    wa_optin: fd.get("wa_optin") === "on",
  }).select("id").single();
  if (error) return { ok: false, msg: error.code === "23505" ? "Nomor sudah terdaftar, cari namanya di daftar." : "Belum tersimpan." };
  const { data: q } = await supabase.rpc("event_checkin", { p_contact: data.id });
  if (phone && fd.get("wa_optin") === "on")
    await supabase.from("contacts").insert({ tenant_id: tenant.id, segment: "wa_list", name, phone, wa_optin: true, source: "walk_in", created_by: user.id });
  revalidateWorkspace(slug, "launch");
  return { ok: true, msg: `${name} dapat nomor antrian ${q}.`, at: Date.now() };
}

export async function inviteMember(slug: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const { supabase, tenant, role, user } = await requireTenant(slug);
  if (!["owner", "admin"].includes(role)) return { ok: false, msg: "Hanya pemilik/admin yang bisa mengundang." };
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const r = String(fd.get("role") ?? "editor");
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, msg: "Email belum valid." };
  if (!["admin", "editor", "approver"].includes(r)) return { ok: false, msg: "Peran tidak dikenal." };
  const { error } = await supabase.from("tenant_invites").insert({ tenant_id: tenant.id, email, role: r, invited_by: user.id });
  if (error) return { ok: false, msg: error.code === "23505" ? "Email ini sudah diundang." : "Undangan belum tersimpan." };
  revalidateWorkspace(slug, "pengaturan");
  return { ok: true, msg: `Undangan untuk ${email} siap. Minta dia masuk lewat halaman login dengan email ini.`, at: Date.now() };
}

export async function revokeInvite(slug: string, id: string) {
  const { supabase, tenant } = await requireTenant(slug);
  await supabase.from("tenant_invites").delete().eq("tenant_id", tenant.id).eq("id", id);
  revalidateWorkspace(slug, "pengaturan");
}

const KITS = new Set(["wa_kit", "follow_up_kit", "outreach_kit", "community_kit"]);

/** Ask Hazna / Aiza / Citra / Wulan to (re)write their deliverable. Runs in the background worker. */
export async function runKit(slug: string, kind: string) {
  const { supabase, tenant } = await requireTenant(slug);
  if (!KITS.has(kind)) return;
  const { count } = await supabase.from("jobs").select("id", { count: "exact", head: true })
    .eq("tenant_id", tenant.id).eq("kind", kind).in("status", ["queued", "running"]);
  if (!count) await supabase.from("jobs").insert({ tenant_id: tenant.id, kind, payload: {} });
  const { after } = await import("next/server");
  const { runWorker } = await import("@/lib/jobs/worker");
  after(async () => { try { await runWorker(2, 240_000); } catch (e) { console.error("worker", e); } });
  revalidateWorkspace(slug, "", "layout");
}
