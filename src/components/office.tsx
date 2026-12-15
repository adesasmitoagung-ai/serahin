"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { CapabilityChips, CapabilityList } from "./capability-chips";
import { byUsefulness, type CapabilityVM } from "@/lib/workforce/capability-state";

export type DeskVM = {
  id: string; name: string; role: string; room: string; color: string; job: string; how: string[];
  status: "work" | "wait" | "done" | "soon"; text: string; progress: number; metrics: [string, string][];
  briefs: { body: string; at: string }[];
  /** Kemampuan dari katalog beserta statusnya di tenant ini; profile = id katalog untuk halaman /tim/<id>. */
  caps?: CapabilityVM[]; locked?: boolean; profile?: string;
};
type RoomVM = { id: string; name: string; desc: string };

const DOT: Record<DeskVM["status"], string> = {
  work: "bg-emerald-500 dot-work", wait: "bg-amber-400", done: "bg-sky-500", soon: "bg-neutral-300",
};
const LABEL: Record<DeskVM["status"], string> = { work: "Sedang bekerja", wait: "Menunggu", done: "Selesai", soon: "Segera aktif" };

export function Avatar({ color, photo, size = 52 }: { color: string; photo?: string; size?: number }) {
  if (photo) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={photo} alt="" width={size} height={size} className="shrink-0 rounded-full border-2 border-white object-cover shadow-sm" style={{ width: size, height: size }} />;
  }
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="shrink-0">
      <circle cx="32" cy="32" r="32" fill={color} />
      <ellipse cx="32" cy="66" rx="22" ry="18" fill="#0005" />
      <circle cx="32" cy="27" r="12" fill="#ffe3cf" />
      <path d="M20 26c0-9 6-14 12-14s12 5 12 14c-3-4-7-6-12-6s-9 2-12 6z" fill="#2b1d16" />
      <rect x="18" y="44" width="28" height="14" rx="3" fill="#e9e4e6" />
      <rect x="20" y="46" width="24" height="9" rx="1" fill="#2a2529" />
      <circle cx="32" cy="50.5" r="1.5" fill={color} />
    </svg>
  );
}

export function Office({ base, rooms, desks, twin, photo, canBrief, sendBrief }: {
  base: string; rooms: RoomVM[]; desks: DeskVM[]; twin: DeskVM; photo?: string; canBrief: boolean;
  sendBrief: (fd: FormData) => Promise<{ ok: boolean; error?: string }>;
}) {
  const [open, setOpen] = useState<DeskVM | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const closeBtn = useRef<HTMLButtonElement>(null);
  const router = useRouter();

  useEffect(() => {
    if (!open) return;
    closeBtn.current?.focus();
    const k = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open]);
  useEffect(() => { if (toast) { const t = setTimeout(() => setToast(null), 2800); return () => clearTimeout(t); } }, [toast]);

  const desk = (d: DeskVM, isTwin = false) => (
    <button key={d.id} onClick={() => setOpen(d)} aria-label={`Buka profil ${d.name}`}
      className={`group grid w-full grid-cols-[52px_minmax(0,1fr)] items-center gap-3 rounded-2xl border p-3 text-left transition hover:-translate-y-0.5 hover:shadow-md ${isTwin ? "border-[var(--accent)] bg-[#fff8e6]" : "border-[var(--brand-line)] bg-[var(--ground)] hover:bg-[var(--brand-soft)]"} ${d.status === "soon" ? "opacity-75" : ""}`}>
      <Avatar color={d.color} photo={isTwin ? photo : undefined} />
      <span className="min-w-0">
        <span className="font-semibold text-[var(--ink)]">{d.name}</span> <span className="text-xs text-[var(--ink-3)]">· {d.role}</span>
        {d.locked && <span className="ml-1 rounded-full bg-neutral-100 px-1.5 py-0.5 text-[10px] font-medium text-neutral-500">Belum direkrut</span>}
        <span className="mt-1 flex items-start gap-2 text-[13px] leading-snug text-[var(--ink-2)]">
          <i className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${DOT[d.status]}`} />{d.text}
        </span>
        <span className="mt-2 block h-1 overflow-hidden rounded bg-[var(--brand-soft)]"><i className="block h-full rounded bg-[var(--brand)] transition-all duration-700" style={{ width: `${d.progress}%` }} /></span>
        {d.caps && <CapabilityChips caps={[...d.caps].sort(byUsefulness)} />}
      </span>
    </button>
  );

  return (
    <>
      <div className="grid gap-4 lg:grid-cols-3">
        {rooms.map((r) => {
          const list = desks.filter((d) => d.room === r.id);
          return (
            <section key={r.id} className="flex flex-col rounded-2xl border border-[var(--brand-line)] bg-white p-4 shadow-[0_1px_2px_rgba(80,20,50,.04)]">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="font-semibold text-[var(--ink)]">{r.name}</h3>
                <span className="rounded-full bg-[var(--brand-soft)] px-2 py-0.5 text-xs font-medium text-[var(--brand-ink)]">{list.length + (r.id === "studio" ? 1 : 0)} karyawan</span>
              </div>
              <p className="mb-3 text-xs text-[var(--ink-3)]">{r.desc}</p>
              <div className="grid gap-2.5">{list.map((d) => desk(d))}{r.id === "studio" && desk(twin, true)}</div>
            </section>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap gap-4 text-xs text-[var(--ink-3)]">
        {(Object.keys(LABEL) as DeskVM["status"][]).map((s) => <span key={s} className="flex items-center gap-1.5"><i className={`h-2 w-2 rounded-full ${DOT[s]}`} />{LABEL[s]}</span>)}
      </div>

      <div className={`fixed inset-0 z-40 bg-black/40 transition-opacity ${open ? "opacity-100" : "pointer-events-none opacity-0"}`} onClick={() => setOpen(null)} />
      <aside aria-label="Profil karyawan" aria-hidden={!open}
        className={`fixed right-0 top-0 z-50 h-full w-full max-w-md overflow-y-auto bg-white p-6 shadow-2xl transition-transform duration-300 ${open ? "translate-x-0" : "translate-x-full"}`}>
        {open && (
          <>
            <button ref={closeBtn} onClick={() => setOpen(null)} aria-label="Tutup" className="absolute right-4 top-4 grid h-11 w-11 place-items-center rounded-full bg-[var(--brand-soft)] text-xl">×</button>
            <div className="flex items-center gap-4">
              <Avatar color={open.color} photo={open.id === "twin" ? photo : undefined} size={72} />
              <div><h2 className="text-2xl font-semibold">{open.name}</h2><div className="text-sm text-[var(--ink-3)]">{open.role}</div></div>
            </div>
            <p className="mt-4 flex items-start gap-2 rounded-xl bg-[var(--ground-2)] p-3 text-sm"><i className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${DOT[open.status]}`} /><span><b>{LABEL[open.status]}:</b> {open.text}</span></p>
            <h3 className="mt-5 text-sm font-semibold">Tugas saya</h3>
            <p className="mt-1 text-sm text-[var(--ink-2)]">{open.job}</p>
            {open.caps && open.caps.length > 0 && (
              <>
                <div className="mt-5 flex items-baseline justify-between gap-2">
                  <h3 className="text-sm font-semibold">Kemampuan saya</h3>
                  {open.profile && <Link href={`${base}/tim/${open.profile}`} className="text-xs font-medium text-[var(--brand)]">Profil lengkap →</Link>}
                </div>
                <div className="mt-2"><CapabilityList caps={open.caps} base={base} /></div>
              </>
            )}
            <h3 className="mt-5 text-sm font-semibold">Cara saya bekerja</h3>
            <ol className="mt-2 grid gap-2">
              {open.how.map((h, i) => (
                <li key={i} className="grid grid-cols-[26px_minmax(0,1fr)] gap-2 text-sm"><span className="grid h-6 w-6 place-items-center rounded-full bg-[var(--brand)] text-xs font-semibold text-white">{i + 1}</span>{h}</li>
              ))}
            </ol>
            <h3 className="mt-5 text-sm font-semibold">Kinerja</h3>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {open.metrics.map(([v, l]) => <div key={l} className="rounded-xl bg-[var(--brand-soft)] p-3"><b className="block text-xl">{v}</b><span className="text-xs text-[var(--ink-3)]">{l}</span></div>)}
            </div>
            {open.briefs.length > 0 && (
              <>
                <h3 className="mt-5 text-sm font-semibold">Arahan terakhir dari Ibu</h3>
                <ul className="mt-2 grid gap-2">{open.briefs.map((b, i) => <li key={i} className="rounded-xl border border-[var(--brand-line)] p-3 text-sm">{b.body}<div className="mt-1 text-xs text-[var(--ink-3)]">{b.at}</div></li>)}</ul>
              </>
            )}
            {canBrief && open.status !== "soon" && !open.locked && (
              <form className="mt-5" action={(fd) => start(async () => {
                const r = await sendBrief(fd);
                if (r.ok) { setToast(`${open.name} sudah menerima arahan Ibu.`); setOpen(null); router.refresh(); }
                else setToast(r.error ?? "Gagal mengirim arahan.");
              })}>
                <input type="hidden" name="agent" value={open.id} />
                <label htmlFor="brief" className="text-sm font-semibold">Beri arahan ke {open.name}</label>
                <textarea id="brief" name="body" required maxLength={2000} rows={3} className="input text-base" placeholder="Contoh: minggu ini fokus ke pembaca usia 25–30 yang baru pindah kerja" />
                <button disabled={pending} className="btn mt-2 min-h-11 w-full">{pending ? "Mengirim…" : "Kirim arahan"}</button>
              </form>
            )}
          </>
        )}
      </aside>
      <div role="status" className={`fixed bottom-5 left-1/2 z-[60] -translate-x-1/2 rounded-xl bg-[var(--brand-ink)] px-4 py-3 text-sm text-white shadow-lg transition ${toast ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-4 opacity-0"}`}>{toast}</div>
    </>
  );
}

/** Re-fetch server data every 20 s while the tab is visible, so statuses stay live. */
export function AutoRefresh({ every = 20000 }: { every?: number }) {
  const router = useRouter();
  useEffect(() => {
    const id = setInterval(() => { if (document.visibilityState === "visible") router.refresh(); }, every);
    return () => clearInterval(id);
  }, [router, every]);
  return null;
}
