import Link from "next/link";
import type { WorkspaceCtx } from "@/lib/workspace/context";
import { featureFor, featureVisible } from "@/lib/workspace/features";
import { IG_SKILLS } from "@/lib/channels/instagram/skills";
import { InstagramStatus } from "./instagram-status";

/** Satu halaman Instagram: status akun, kemampuan yang sudah jalan (dengan tautan), dan yang belum terhubung. */
export async function InstagramView({ ctx }: { ctx: WorkspaceCtx }) {
  const { base, active, features } = ctx;
  const open = (route: string) => { const f = featureFor(route.split("/")[0]); return !!f && featureVisible(f, active, features); };
  const live = IG_SKILLS.filter((s) => s.route);
  const later = IG_SKILLS.filter((s) => !s.route);
  return (
    <>
      <header>
        <div className="eyebrow">Instagram</div>
        <h1 className="page-title">Instagram Anda, dari riset sampai tayang</h1>
        <p className="page-lead">Tim AI memantau yang sedang ramai, menulis konten dari dokumen bisnis Anda, lalu memposting setelah Anda setujui. Semua bahan hanya dari workspace Anda sendiri.</p>
      </header>
      <InstagramStatus ctx={ctx} />
      <section className="space-y-3">
        <h2 className="section-title">Sudah bisa dipakai</h2>
        <div className="grid gap-3 md:grid-cols-2">
          {live.map((s) => {
            const can = open(s.route!);
            return (
              <article key={s.key} className="card flex flex-col gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-semibold">{s.name}</h3>
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-800">Aktif</span>
                </div>
                <p className="text-sm text-[var(--ink-2)]">{s.summary}</p>
                <p className="text-xs text-[var(--ink-3)]">Dikerjakan {s.who} · {s.credits}</p>
                {can
                  ? <Link href={`${base}/${s.route}`} className="btn-ghost mt-auto self-start !py-1.5 text-sm">Buka →</Link>
                  : <span className="mt-auto text-xs text-[var(--ink-3)]">Halamannya belum aktif di workspace ini</span>}
              </article>
            );
          })}
        </div>
      </section>
      <section className="space-y-3">
        <h2 className="section-title">Belum terhubung</h2>
        <p className="text-sm text-[var(--ink-3)]">Sudah dirancang, mesinnya belum tersambung ke akun Instagram. Akan aktif bertahap.</p>
        <div className="grid gap-3 md:grid-cols-3">
          {later.map((s) => (
            <article key={s.key} className="rounded-2xl border border-dashed border-[var(--brand-line)] bg-white/60 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-semibold">{s.name}</h3>
                <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">{s.draft ? "Draf saja" : "Belum terhubung"}</span>
              </div>
              <p className="mt-1 text-sm text-[var(--ink-2)]">{s.summary}</p>
              <p className="mt-1 text-xs text-[var(--ink-3)]">{s.who} · perkiraan {s.credits}</p>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}
