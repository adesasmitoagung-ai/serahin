"use client";
import { useActionState } from "react";
import type { RsvpState } from "./actions";

export function RsvpForm({ action, open }: { action: (p: RsvpState, fd: FormData) => Promise<RsvpState>; open: boolean }) {
  const [s, formAction, pending] = useActionState(action, { ok: false });
  if (s.done) return (
    <div role="status" className="feed-in rounded-2xl bg-[var(--brand-soft)] p-5 text-center">
      <div className="text-3xl">🎉</div><p className="mt-2 font-medium text-[var(--brand-ink)]">{s.msg}</p>
      <p className="mt-1 text-sm text-[var(--ink-2)]">Kami kirim pengingat lewat WhatsApp sebelum acara.</p>
    </div>);
  if (!open) return <p className="rounded-xl bg-[var(--ground-2)] p-4 text-center text-sm">Kuota pendaftaran online sudah penuh. Anda tetap bisa datang langsung selama tempat tersedia.</p>;
  return (
    <form action={formAction} className="space-y-3">
      <label className="label">Nama lengkap<input name="name" required minLength={2} maxLength={80} autoComplete="name" className="input" /></label>
      <label className="label">Nomor WhatsApp<input name="phone" required type="tel" inputMode="tel" autoComplete="tel" placeholder="08…" className="input" /></label>
      <input name="website" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />
      <label className="flex items-start gap-2 text-sm text-[var(--ink-2)]"><input type="checkbox" name="optin" defaultChecked className="mt-0.5 accent-[var(--brand)]" /> Saya mau menerima kabar buku & bab bonus lewat WhatsApp (bisa berhenti kapan saja).</label>
      <button className="btn w-full !py-3" disabled={pending}>{pending ? "Mendaftarkan…" : "Daftar hadir gratis"}</button>
      {s.msg && !s.ok && <p role="alert" className="text-sm text-red-700">{s.msg}</p>}
    </form>);
}
