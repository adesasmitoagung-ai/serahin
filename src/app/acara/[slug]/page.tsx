import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { fmtDate } from "@/lib/playbooks";
import { RsvpForm } from "./rsvp-form";
import { rsvp } from "./actions";

type Info = Record<string, string | number | boolean | null> & { tenant: string; open: boolean; seats_left: number };

async function load(slug: string): Promise<Info | null> {
  const supabase = await supabaseServer();
  const { data } = await supabase.rpc("event_public", { p_slug: slug });
  return (data as Info | null) ?? null;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const i = await load((await params).slug);
  return { title: i ? String(i.event_title || `Acara ${i.tenant}`) : "Acara", description: i ? `Daftar hadir: ${i.event_branch ?? ""}` : undefined };
}

export default async function Acara({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const i = await load(slug);
  if (!i) notFound();
  const date = typeof i.event_date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(i.event_date) ? i.event_date : null;
  return (
    <main className="min-h-screen bg-[var(--ground)] px-4 py-10">
      <div className="mx-auto max-w-md">
        <div className="text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {i.photo ? <img src={String(i.photo)} alt="" className="mx-auto h-24 w-24 rounded-full border-4 border-white object-cover shadow" /> : null}
          <div className="eyebrow mt-4">Undangan acara</div>
          <h1 className="mt-1 text-2xl font-semibold leading-tight">{String(i.event_title || `Launching ${i.book_title || i.tenant}`)}</h1>
          {i.host ? <p className="mt-1 text-sm text-[var(--ink-2)]">bersama {String(i.host)}</p> : null}
        </div>
        <section className="card mt-6 space-y-2 text-sm">
          <div className="flex gap-3"><span aria-hidden>📅</span><span>{date ? fmtDate(date, true) : "Tanggal segera diumumkan"}{i.event_time ? ` · ${i.event_time}` : ""}</span></div>
          <div className="flex gap-3"><span aria-hidden>📍</span><span>{String(i.event_branch || "Gramedia")}{i.event_address ? <><br /><span className="text-[var(--ink-3)]">{String(i.event_address)}</span></> : null}</span></div>
          {i.event_bonus ? <div className="flex gap-3"><span aria-hidden>🎁</span><span>{String(i.event_bonus)}</span></div> : null}
          {i.event_program ? <div className="whitespace-pre-line border-t border-[var(--brand-line)] pt-2 text-[var(--ink-2)]">{String(i.event_program)}</div> : null}
        </section>
        <section className="card mt-4">
          {i.open && i.seats_left <= 30 ? <p className="mb-3 text-center text-sm font-medium text-[var(--brand)]">Tersisa {i.seats_left} tempat</p> : null}
          <RsvpForm action={rsvp.bind(null, slug)} open={!!i.open} />
        </section>
        <p className="mt-6 text-center text-xs text-[var(--ink-3)]">Data Anda hanya dipakai penyelenggara untuk acara ini.</p>
      </div>
    </main>
  );
}
