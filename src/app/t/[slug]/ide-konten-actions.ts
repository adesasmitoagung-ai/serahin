"use server";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { requireTenant } from "@/lib/tenant";
import { revalidateWorkspace, workspaceBase } from "@/lib/workspace/revalidate";
import { runWorker } from "@/lib/jobs/worker";

/**
 * Ide konten AI (Content Intelligence). Job AI hanya lewat RPC (content_package_request / content_discover_request);
 * tenant_id selalu dari slug yang lolos RLS. Klien hanya mengubah status, favorit, dan angka performa paket.
 */
type State = { ok: boolean; msg?: string; at?: number };
const done = (ok: boolean, msg: string): State => ({ ok, msg, at: Date.now() });
const KEY = /^[a-z0-9][a-z0-9_-]{0,40}$/;
const UUID = /^[0-9a-f-]{36}$/;

function kick() {
  after(async () => {
    try { await runWorker(2, 240_000); } catch (e) { console.error("worker", e); }
  });
}
const refresh = (slug: string) => revalidateWorkspace(slug, "ide-konten");
const keyOf = (fd: FormData, k: string) => { const v = String(fd.get(k) ?? ""); return KEY.test(v) ? v : ""; };

/** Mode 1 terpandu dan variasi: semua pilihan berupa key master; arahan bebas maks 500 karakter. */
export async function requestPackage(slug: string, _prev: State, fd: FormData): Promise<State> {
  const { supabase, tenant } = await requireTenant(slug);
  const parent = String(fd.get("parent") ?? "");
  const inputs = {
    objective: keyOf(fd, "objective"), funnel: keyOf(fd, "funnel"), angle: keyOf(fd, "angle"), persona: keyOf(fd, "persona"),
    format: keyOf(fd, "format"), hook_type: keyOf(fd, "hook_type"), platform: keyOf(fd, "platform"),
    duration: Number(fd.get("duration") ?? 30), note: String(fd.get("note") ?? "").trim().slice(0, 500),
  };
  const { data, error } = await supabase.rpc("content_package_request", {
    p_tenant: tenant.id, p_inputs: inputs, p_parent: UUID.test(parent) ? parent : null,
  });
  if (error) return done(false, error.message);
  kick();
  refresh(slug);
  redirect(`${workspaceBase(fd, slug)}/ide-konten?v=hasil&id=${data}`);
}

export async function requestDiscovery(slug: string, _prev: State, fd: FormData): Promise<State> {
  const { supabase, tenant } = await requireTenant(slug);
  const { error } = await supabase.rpc("content_discover_request", {
    p_tenant: tenant.id, p_note: String(fd.get("note") ?? "").trim().slice(0, 500) || null,
  });
  if (error) return done(false, error.message);
  kick();
  refresh(slug);
  return done(true, "Arif sedang mencari ide. Hasilnya muncul di halaman ini dalam 1–2 menit.");
}

const STATUSES = ["draf", "disetujui", "produksi", "tayang", "arsip"];
export async function setPackageStatus(slug: string, id: string, status: string) {
  if (!UUID.test(id) || !STATUSES.includes(status)) throw new Error("Permintaan tidak valid.");
  const { supabase, tenant } = await requireTenant(slug);
  const { error } = await supabase.from("content_packages").update({ status }).eq("tenant_id", tenant.id).eq("id", id);
  if (error) throw new Error(error.message);
  refresh(slug);
}

export async function toggleFavorite(slug: string, id: string, favorite: boolean) {
  if (!UUID.test(id)) throw new Error("Permintaan tidak valid.");
  const { supabase, tenant } = await requireTenant(slug);
  const { error } = await supabase.from("content_packages").update({ favorite }).eq("tenant_id", tenant.id).eq("id", id);
  if (error) throw new Error(error.message);
  refresh(slug);
}

const METRICS = ["views", "likes", "comments", "shares", "saves", "clicks"] as const;
/** Performa diisi manual sampai integrasi Instagram, TikTok, dan Meta Ads terhubung. */
export async function savePerformance(slug: string, id: string, _prev: State, fd: FormData): Promise<State> {
  if (!UUID.test(id)) return done(false, "Permintaan tidak valid.");
  const { supabase, tenant } = await requireTenant(slug);
  const perf: Record<string, unknown> = { updated_at: new Date().toISOString() };
  for (const m of METRICS) {
    const raw = String(fd.get(m) ?? "").replace(/[.,\s]/g, "");
    if (!raw) continue;
    const n = Number(raw);
    if (!Number.isInteger(n) || n < 0 || n > 1e10) return done(false, "Isi angka bulat tanpa koma.");
    perf[m] = n;
  }
  const note = String(fd.get("perf_note") ?? "").trim().slice(0, 300);
  if (note) perf.note = note;
  const { error } = await supabase.from("content_packages").update({ performance: perf }).eq("tenant_id", tenant.id).eq("id", id);
  if (error) return done(false, "Angka belum tersimpan. Coba lagi.");
  refresh(slug);
  return done(true, "Tersimpan");
}

const MASTER_KINDS = ["angle", "persona"];
/** Angle dan persona milik tenant (owner/admin). key dibuat dari label; RLS juga memeriksa peran. */
export async function addMaster(slug: string, kind: string, _prev: State, fd: FormData): Promise<State> {
  if (!MASTER_KINDS.includes(kind)) return done(false, "Jenis tidak dikenal.");
  const { supabase, tenant, user, role } = await requireTenant(slug);
  if (!["owner", "admin"].includes(role)) return done(false, "Hanya pemilik atau admin yang bisa menambah.");
  const label = String(fd.get("label") ?? "").trim().replace(/\s+/g, " ").slice(0, 120);
  if (label.length < 3) return done(false, "Tulis namanya dulu.");
  const key = `${kind === "angle" ? "a" : "p"}-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30) || "baru"}`;
  const f = (k: string) => String(fd.get(k) ?? "").trim().slice(0, 300);
  const data = kind === "angle"
    ? { category: f("category"), funnel: KEY.test(f("funnel")) ? f("funnel") : "tofu", trigger: f("trigger"), hook: f("hook") }
    : { pain: f("pain"), want: f("want") };
  const { error } = await supabase.from("content_masters")
    .insert({ tenant_id: tenant.id, kind, key, label, data, source: "custom", created_by: user.id });
  if (error) return done(false, error.code === "23505" ? "Nama ini sudah ada." : "Belum tersimpan. Coba lagi.");
  refresh(slug);
  return done(true, "Ditambahkan");
}

export async function toggleMaster(slug: string, id: string, active: boolean) {
  if (!UUID.test(id)) throw new Error("Permintaan tidak valid.");
  const { supabase, tenant, role } = await requireTenant(slug);
  if (!["owner", "admin"].includes(role)) throw new Error("Hanya pemilik atau admin yang bisa mengubah.");
  const { error } = await supabase.from("content_masters").update({ active }).eq("tenant_id", tenant.id).eq("id", id);
  if (error) throw new Error(error.message);
  refresh(slug);
}
