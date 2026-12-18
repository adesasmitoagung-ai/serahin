"use server";
import { requireTenant } from "@/lib/tenant";
import { revalidateWorkspace } from "@/lib/workspace/revalidate";
import { normPhone } from "@/lib/playbooks";
import { parseChat, guessProspect } from "@/lib/leads/chat-parse";

type FormState = { ok: boolean; msg?: string; at?: number };
const STAGES = new Set(["cold", "warm", "hot", "customer"]);
const MAX_FILE = 2_000_000;

/** Wake the worker right after the response, so the team sees Hazna's verdict in seconds. */
async function kick() {
  const { after } = await import("next/server");
  const { runWorker } = await import("@/lib/jobs/worker");
  after(async () => { try { await runWorker(3, 240_000); } catch (e) { console.error("worker", e); } });
}

/**
 * Add a lead from a pasted chat or a WhatsApp "Export chat" .txt. Same phone = same lead (messages appended).
 * Then Hazna classifies it (cold/warm/hot/customer) in the background.
 */
export async function importChat(slug: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const { supabase, tenant, user } = await requireTenant(slug);
  let text = String(fd.get("chat") ?? "");
  const file = fd.get("file");
  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_FILE) return { ok: false, msg: "File terlalu besar (maks 2 MB). Ekspor chat tanpa media." };
    if (!/\.txt$/i.test(file.name) && !file.type.startsWith("text/")) return { ok: false, msg: "Unggah file .txt hasil Ekspor chat WhatsApp." };
    text = `${text}\n${await file.text()}`;
  }
  text = text.trim();
  if (!text) return { ok: false, msg: "Tempel chat atau unggah file ekspor WhatsApp." };

  let name = String(fd.get("name") ?? "").trim().slice(0, 120);
  const rawPhone = String(fd.get("phone") ?? "").trim();
  const phone = rawPhone ? normPhone(rawPhone) : null;
  if (rawPhone && !phone) return { ok: false, msg: "Nomor WhatsApp belum valid." };
  const msgs = parseChat(text, name);
  if (!name) name = (guessProspect(msgs) ?? "").slice(0, 120);
  if (!name) return { ok: false, msg: "Isi nama calon pembeli." };

  // Find the lead by phone (unique per tenant+segment), else create it.
  let id: string | undefined;
  if (phone) {
    const { data } = await supabase.from("contacts").select("id").eq("tenant_id", tenant.id).eq("segment", "lead").eq("phone", phone).maybeSingle();
    id = data?.id;
  }
  const last = msgs.reduce<string | null>((a, m) => (m.sentAt && (!a || m.sentAt > a) ? m.sentAt : a), null) ?? new Date().toISOString();
  if (!id) {
    const { data, error } = await supabase.from("contacts").insert({
      tenant_id: tenant.id, segment: "lead", status: "new", name, phone, source: file instanceof File && file.size ? "wa_export" : "chat_paste",
      note: String(fd.get("note") ?? "").trim().slice(0, 2000) || null, last_message_at: last, created_by: user.id,
    }).select("id").single();
    if (error || !data) return { ok: false, msg: "Lead belum tersimpan." };
    id = data.id;
  } else {
    await supabase.from("contacts").update({ last_message_at: last }).eq("id", id).eq("tenant_id", tenant.id);
  }

  const rows = msgs.map((m) => ({
    tenant_id: tenant.id, contact_id: id, direction: m.direction, sender: m.sender?.slice(0, 120) ?? null,
    body: m.body, sent_at: m.sentAt, source: file instanceof File && file.size ? "wa_export" : "paste", created_by: user.id,
  }));
  for (let i = 0; i < rows.length; i += 100) {
    const { error } = await supabase.from("lead_messages").insert(rows.slice(i, i + 100));
    if (error) return { ok: false, msg: "Chat belum tersimpan." };
  }
  await supabase.from("jobs").insert({ tenant_id: tenant.id, kind: "lead_classify", payload: { contact_id: id } });
  await kick();
  revalidateWorkspace(slug, "", "layout");
  return { ok: true, msg: `${name}: ${rows.length} pesan masuk. Hazna sedang membaca chatnya…`, at: Date.now() };
}

/** The team moves a card by hand (e.g. confirms a payment). The AI never downgrades a team-set "customer". */
export async function setStage(slug: string, id: string, fd: FormData) {
  const { supabase, tenant } = await requireTenant(slug);
  const stage = String(fd.get("stage") ?? "");
  if (!STAGES.has(stage)) return;
  await supabase.from("contacts").update({
    stage, stage_by: "team", stage_at: new Date().toISOString(), status: stage === "customer" ? "deal" : "contacted",
  }).eq("id", id).eq("tenant_id", tenant.id).eq("segment", "lead");
  revalidateWorkspace(slug, "leads");
}

/** Add the latest messages of a lead (paste) and re-read the whole conversation. */
export async function addMessages(slug: string, id: string, fd: FormData) {
  const { supabase, tenant, user } = await requireTenant(slug);
  const text = String(fd.get("chat") ?? "").trim();
  const { data: c } = await supabase.from("contacts").select("name").eq("id", id).eq("tenant_id", tenant.id).eq("segment", "lead").maybeSingle();
  if (!c) return;
  if (text) {
    const msgs = parseChat(text, c.name);
    if (msgs.length) {
      await supabase.from("lead_messages").insert(msgs.map((m) => ({
        tenant_id: tenant.id, contact_id: id, direction: m.direction, sender: m.sender?.slice(0, 120) ?? null,
        body: m.body, sent_at: m.sentAt, source: "paste", created_by: user.id,
      })));
      await supabase.from("contacts").update({ last_message_at: new Date().toISOString() }).eq("id", id).eq("tenant_id", tenant.id);
    }
  }
  const { count } = await supabase.from("jobs").select("id", { count: "exact", head: true })
    .eq("tenant_id", tenant.id).eq("kind", "lead_classify").in("status", ["queued", "running"]).contains("payload", { contact_id: id });
  if (!count) await supabase.from("jobs").insert({ tenant_id: tenant.id, kind: "lead_classify", payload: { contact_id: id } });
  await kick();
  revalidateWorkspace(slug, "leads");
}

/** Hazna mengubah draf balasan jadi pesan suara (job lead_voice, dijalankan worker). */
export async function makeVoice(slug: string, id: string) {
  const { supabase, tenant } = await requireTenant(slug);
  const { data: c } = await supabase.from("contacts").select("reply_draft").eq("id", id).eq("tenant_id", tenant.id).eq("segment", "lead").maybeSingle();
  if (!c?.reply_draft) return;
  const { count } = await supabase.from("jobs").select("id", { count: "exact", head: true })
    .eq("tenant_id", tenant.id).eq("kind", "lead_voice").in("status", ["queued", "running"]).contains("payload", { contact_id: id });
  if (!count) await supabase.from("jobs").insert({ tenant_id: tenant.id, kind: "lead_voice", payload: { contact_id: id } });
  await kick();
  revalidateWorkspace(slug, "leads");
}
