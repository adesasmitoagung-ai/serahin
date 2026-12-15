"use server";
import { after } from "next/server";
import { requireTenant } from "@/lib/tenant";
import { revalidateWorkspace } from "@/lib/workspace/revalidate";
import { runWorker } from "@/lib/jobs/worker";
import { KB_KIND_LABEL, productInfoText, type KbKind } from "@/lib/kb/templates";

/** Knowledge base milik tenant. tenant_id selalu dari slug yang lolos RLS, tidak pernah dari form. */
type State = { ok: boolean; msg?: string; at?: number };
const done = (ok: boolean, msg: string): State => ({ ok, msg, at: Date.now() });
const clean = (v: FormDataEntryValue | null, max: number) => String(v ?? "").trim().replace(/[ \t]+/g, " ").slice(0, max);
const isKind = (v: string): v is KbKind => v in KB_KIND_LABEL;

function kick() {
  after(async () => {
    try { await runWorker(4, 240_000); } catch (e) { console.error("worker", e); }
  });
}

async function saveDoc(slug: string, kind: KbKind, title: string, text: string): Promise<State> {
  const { supabase, tenant, user } = await requireTenant(slug);
  const { data: doc, error } = await supabase.from("kb_documents")
    .insert({ tenant_id: tenant.id, title, kind, content_text: text, created_by: user.id })
    .select("id").single();
  if (error || !doc) return done(false, "Belum tersimpan. Coba lagi.");
  await supabase.from("jobs").insert({ tenant_id: tenant.id, kind: "kb_embed", payload: { document_id: doc.id } });
  kick();
  revalidateWorkspace(slug, "kb");
  return done(true, "Tersimpan. Tim AI sedang mempelajarinya.");
}

/** Form "Info produk cepat": nama, link, dan beberapa fakta menjadi satu dokumen KB jenis product. */
export async function addProductInfo(slug: string, _prev: State, fd: FormData): Promise<State> {
  const name = clean(fd.get("name"), 160);
  const link = clean(fd.get("link"), 500) || null;
  const facts = fd.getAll("fact").map((f) => clean(f, 400)).filter(Boolean).slice(0, 8);
  if (!name) return done(false, "Isi nama produk.");
  if (link && !/^https?:\/\//i.test(link)) return done(false, "Link harus diawali http:// atau https://");
  if (!facts.length) return done(false, "Isi minimal satu fakta produk.");
  return saveDoc(slug, "product", `Info produk: ${name}`, productInfoText({ name, link, facts }));
}

/** Tulis dokumen langsung di halaman (tanpa file). */
export async function addKbText(slug: string, _prev: State, fd: FormData): Promise<State> {
  const kind = String(fd.get("kind") ?? "");
  const text = String(fd.get("text") ?? "").trim().slice(0, 200_000);
  if (!isKind(kind)) return done(false, "Jenis dokumen tidak dikenal.");
  if (text.length < 20) return done(false, "Tulis isinya dulu (minimal satu kalimat).");
  const title = clean(fd.get("title"), 200) || `${KB_KIND_LABEL[kind]} (${new Date().toLocaleDateString("id-ID", { timeZone: "Asia/Jakarta" })})`;
  return saveDoc(slug, kind, title, text);
}

/** Proses ulang dokumen yang gagal atau macet (bukan yang sudah siap). */
export async function retryKbDocument(slug: string, id: string) {
  const { supabase, tenant } = await requireTenant(slug);
  const { data: doc } = await supabase.from("kb_documents").update({ status: "pending" })
    .eq("id", id).eq("tenant_id", tenant.id).neq("status", "ready").select("id").maybeSingle();
  if (doc) {
    await supabase.from("jobs").insert({ tenant_id: tenant.id, kind: "kb_embed", payload: { document_id: doc.id } });
    kick();
  }
  revalidateWorkspace(slug, "kb");
}

/** Hapus dokumen beserta potongannya (owner/admin; RLS juga membatasi). */
export async function deleteKbDocument(slug: string, id: string) {
  const { supabase, tenant, role } = await requireTenant(slug);
  if (!["owner", "admin"].includes(role)) throw new Error("Hanya pemilik atau admin yang bisa menghapus dokumen.");
  await supabase.from("kb_documents").delete().eq("id", id).eq("tenant_id", tenant.id);
  revalidateWorkspace(slug, "kb");
}
