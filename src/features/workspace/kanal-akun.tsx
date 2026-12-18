import Link from "next/link";
import { KanalTabs } from "@/components/kanal-tabs";
import type { WorkspaceCtx } from "@/lib/workspace/context";
import { appCredentials } from "@/lib/channels/instagram/api";
import { isPlatformAdmin } from "@/lib/admin/auth";
import { featureForRoute, featureVisible } from "@/lib/workspace/features";
import { IG_SKILLS, PLATFORMS, type Platform } from "@/lib/channels/platforms";
import { disconnectInstagram } from "@/app/t/[slug]/actions";

type IgChannel = { id: string; username: string | null; handle: string; status: string; token_expires_at: string | null; last_error: string | null };
type Tone = "ok" | "warn" | "manual" | "soon";
const TONE: Record<Tone, string> = {
  ok: "bg-emerald-50 text-emerald-800",
  warn: "bg-amber-50 text-amber-900",
  manual: "bg-[var(--ground-2)] text-[var(--ink-2)]",
  soon: "border border-dashed border-[var(--brand-line)] text-[var(--ink-3)]",
};
const dateId = (s: string) => new Date(s).toLocaleDateString("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "medium" });

/**
 * Akun terhubung: satu kartu per platform. Instagram tersambung lewat jalur resmi (tayang otomatis); platform lain
 * tetap bisa dipakai lewat ekspor manual sampai sambungan resmi atau perantara tersedia (keputusan owner 17 Des).
 */
export async function AkunView({ ctx, searchParams = {} }: { ctx: WorkspaceCtx; searchParams?: { ig?: string; igok?: string } }) {
  const { slug, base, supabase, tenant, role, active, features } = ctx;
  const isAdmin = ["owner", "admin"].includes(role);
  const [{ data: chans }, { data: pubs }, app, platformAdmin] = await Promise.all([
    supabase.from("channels").select("id, username, handle, status, token_expires_at, last_error")
      .eq("tenant_id", tenant.id).eq("platform", "instagram").eq("publish_via", "api").order("connected_at", { ascending: false }).limit(1),
    supabase.from("publications").select("platform").eq("tenant_id", tenant.id).limit(2000),
    appCredentials().catch(() => null),
    isPlatformAdmin(supabase).catch(() => false),
  ]);
  const ig = ((chans ?? []) as IgChannel[])[0];
  const igLive = ig?.status === "active";
  const posts = (id: string) => ((pubs ?? []) as { platform: string }[]).filter((p) => p.platform === id).length;
  const open = (route: string) => { const f = featureForRoute(route); return !!f && featureVisible(f, active, features); };

  const status = (p: Platform): { tone: Tone; text: string; how: string } => {
    if (p.id === "instagram") {
      if (igLive) return { tone: "ok", text: "Otomatis", how: `Tersambung sebagai @${ig!.username ?? ig!.handle}. Posting yang disetujui tayang sendiri pada jamnya (2 kredit per posting).` };
      if (ig && ig.status !== "disconnected") return { tone: "warn", text: "Perlu disambung ulang", how: ig.last_error ?? "Izin Instagram habis. Hubungkan ulang supaya posting otomatis jalan lagi." };
      return { tone: "manual", text: "Belum terhubung", how: app ? "Hubungkan akun Instagram Bisnis atau Kreator. Sampai tersambung, posting tetap bisa diekspor manual." : "Sambungan Instagram sedang disiapkan serahin. Sementara itu posting diekspor manual." };
    }
    if (p.db) return { tone: "manual", text: "Ekspor manual", how: "Unduh CSV di Antrean tayang lalu unggah ke aplikasi penjadwal. Sambungan otomatis menyusul." };
    return { tone: "soon", text: "Menyusul", how: "Platform ini masuk kalender dan antrean setelah pembaruan berikutnya." };
  };

  return (
    <>
      <KanalTabs base={base} active="akun" />
      <header>
        <h1 className="page-title">Akun terhubung</h1>
        <p className="page-lead">Satu tempat untuk semua sosial media Anda. Platform yang belum tersambung otomatis tetap bisa dipakai lewat ekspor manual.</p>
      </header>
      {searchParams.ig && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{searchParams.ig}</p>}
      {searchParams.igok && <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{searchParams.igok}</p>}

      <section aria-label="Platform" className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {PLATFORMS.map((p) => {
          const st = status(p);
          const n = posts(p.id);
          return (
            <article key={p.id} className={`card flex flex-col gap-3 !p-4`}>
              <div className="flex flex-wrap items-start gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-sm font-bold text-white" style={{ background: p.color }}>{p.label[0]}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-semibold text-[var(--ink)]">{p.label}</h2>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${TONE[st.tone]}`}>{st.text}</span>
                  </div>
                  <p className="mt-0.5 text-sm text-[var(--ink-2)]">{st.how}</p>
                  <p className="mt-1 text-xs text-[var(--ink-3)]">{p.formats} · {p.via}{p.db ? ` · ${n} posting di antrean` : ""}</p>
                  {p.id === "instagram" && igLive && ig?.token_expires_at && <p className="mt-1 text-xs text-[var(--ink-3)]">Izin berlaku sampai {dateId(ig.token_expires_at)}, diperpanjang otomatis.</p>}
                  {p.id === "instagram" && !app && platformAdmin && (
                    <p className="mt-1 text-xs text-amber-800">Super-admin: isi App ID dan App Secret Instagram di <a href="/admin/integrasi" className="underline">Pusat Kendali → Integrasi</a>.</p>
                  )}
                </div>
                {p.id === "instagram" && (
                  <div className="flex w-full gap-2 pl-[52px]">
                    {!igLive && (app && isAdmin
                      ? <a href={`/api/channels/instagram/connect?slug=${encodeURIComponent(slug)}`} className="btn">{ig && ig.status !== "disconnected" ? "Hubungkan ulang" : "Hubungkan"}</a>
                      : <button className="btn" disabled aria-disabled="true" title={app ? "Hanya owner atau admin" : "Sambungan Instagram belum aktif"}>Hubungkan</button>)}
                    {isAdmin && ig && ig.status !== "disconnected" && (
                      <form action={disconnectInstagram.bind(null, slug, ig.id)}><button className="btn-ghost">Putuskan</button></form>
                    )}
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </section>
      <section aria-label="Kemampuan Instagram">
        <h2 className="section-title">Yang dikerjakan tim AI di Instagram</h2>
        <p className="mt-1 text-sm text-[var(--ink-2)]">Kemampuan yang sudah jalan bisa langsung dibuka; yang belum terhubung tetap ditampilkan supaya Anda tahu apa yang menyusul.</p>
                  <ul className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                    {IG_SKILLS.map((s) => {
                      const on = !!s.route && open(s.route);
                      return (
                        <li key={s.key} className={`rounded-xl border p-3 ${on ? "border-[var(--brand-line)] bg-white" : "border-dashed border-[var(--brand-line)] bg-[var(--ground)]"}`}>
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-sm font-semibold leading-snug text-[var(--ink)]">{s.name}</span>
                            <span className={`shrink-0 rounded-full px-1.5 text-[11px] font-semibold ${on ? "bg-emerald-50 text-emerald-800" : "bg-[var(--ground-2)] text-[var(--ink-3)]"}`}>{on ? "Aktif" : s.draft ? "Draf, Anda yang kirim" : "Belum terhubung"}</span>
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-[var(--ink-2)]">{s.summary}</p>
                          <p className="mt-1.5 text-[11px] text-[var(--ink-3)]">{s.who} · {s.credits}</p>
                          {on && <Link href={`${base}/${s.route}`} className="mt-1.5 inline-block text-xs font-semibold text-[var(--brand)] underline">Buka</Link>}
                        </li>
                      );
                    })}
                  </ul>
      </section>
      {!isAdmin && <p className="text-xs text-[var(--ink-3)]">Hanya owner atau admin workspace yang bisa menyambung dan memutus akun.</p>}
    </>
  );
}
