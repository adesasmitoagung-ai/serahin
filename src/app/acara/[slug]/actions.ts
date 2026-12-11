"use server";
import { supabaseServer } from "@/lib/supabase/server";

export type RsvpState = { ok: boolean; msg?: string; at?: number; done?: boolean };

/** Public RSVP. All validation, capacity and dedupe live in the event_rsvp RPC. */
export async function rsvp(slug: string, _prev: RsvpState, fd: FormData): Promise<RsvpState> {
  if (String(fd.get("website") ?? "")) return { ok: true, done: true }; // honeypot
  const supabase = await supabaseServer();
  const { data, error } = await supabase.rpc("event_rsvp", {
    p_slug: slug,
    p_name: String(fd.get("name") ?? "").slice(0, 100),
    p_phone: String(fd.get("phone") ?? "").slice(0, 30),
    p_optin: fd.get("optin") === "on",
  });
  if (error) return { ok: false, msg: "Pendaftaran belum terkirim. Coba lagi sebentar.", at: Date.now() };
  const r = data as { ok: boolean; already?: boolean; error?: string };
  if (!r.ok) return { ok: false, msg: r.error, at: Date.now() };
  return { ok: true, done: true, msg: r.already ? "Nomor ini sudah terdaftar. Sampai jumpa di acara!" : "Terima kasih, tempat Anda sudah tercatat.", at: Date.now() };
}
