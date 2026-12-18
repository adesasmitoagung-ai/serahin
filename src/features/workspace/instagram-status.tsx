import Link from "next/link";
import { Camera } from "lucide-react";
import type { WorkspaceCtx } from "@/lib/workspace/context";
import { appCredentials } from "@/lib/channels/instagram/api";
import { isPlatformAdmin } from "@/lib/admin/auth";
import { featureFor, featureVisible } from "@/lib/workspace/features";

type IgChannel = { status: string; username: string | null; handle: string };

/**
 * Status Instagram tayang otomatis di Beranda. Selalu tampil, juga sebelum integrasi siap, supaya pemilik
 * melihat fitur yang sudah dibangun dan langkah berikutnya (aturan Pak Ade: jangan sembunyikan fitur yang sudah ada).
 * Tombol mengarah ke Kalender konten → Jadwal tayang, tempat akun dihubungkan.
 */
export async function InstagramStatus({ ctx }: { ctx: WorkspaceCtx }) {
  const { supabase, tenant, base, role } = ctx;
  const [{ data: chans }, app, platformAdmin] = await Promise.all([
    supabase.from("channels").select("status, username, handle")
      .eq("tenant_id", tenant.id).eq("platform", "instagram").eq("publish_via", "api").order("connected_at", { ascending: false }).limit(1),
    appCredentials().catch(() => null),
    isPlatformAdmin(supabase).catch(() => false),
  ]);
  const ig = ((chans ?? []) as IgChannel[])[0];
  const connected = !!ig && ig.status !== "disconnected";
  const live = ig?.status === "active";
  const isAdmin = ["owner", "admin"].includes(role);
  const jadwal = featureFor("kanal/akun");
  const canOpen = !!jadwal && featureVisible(jadwal, ctx.active, ctx.features);

  const [label, tone, detail] = live
    ? ["Terhubung", "ok", `Posting Instagram yang Anda jadwalkan dan sudah disetujui tayang sendiri dari @${ig.username ?? ig.handle}. Setiap posting yang tayang memakai 2 kredit.`]
    : connected
      ? [ig.status === "expired" ? "Izin habis" : "Ada kendala", "bad", `Akun @${ig.username ?? ig.handle} perlu dihubungkan ulang supaya posting bisa tayang otomatis.`]
      : !app
        ? ["Belum aktif", "warn", "Koneksi Instagram sedang disiapkan serahin. Setelah aktif, Anda cukup menghubungkan akun Instagram Bisnis atau Kreator, lalu posting yang disetujui tayang sendiri pada jamnya (2 kredit per posting)."]
        : ["Belum terhubung", "warn", isAdmin
            ? "Hubungkan akun Instagram Bisnis atau Kreator Anda. Setelah itu, posting yang disetujui tayang sendiri pada jamnya (2 kredit per posting)."
            : "Owner atau admin workspace bisa menghubungkan akun Instagram, lalu posting yang disetujui tayang sendiri pada jamnya."];
  const badge = tone === "ok" ? "bg-emerald-50 text-emerald-800" : tone === "bad" ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-800";
  const cta = !live && app && isAdmin ? (connected ? "Hubungkan ulang" : "Hubungkan Instagram") : "Buka Jadwal tayang";

  return (
    <section aria-labelledby="ig-h" className="card flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 flex-1 basis-64 items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--brand-soft)] text-[var(--brand)]">
          <Camera aria-hidden className="h-5 w-5" strokeWidth={1.75} />
        </span>
        <div className="min-w-0">
          <h2 id="ig-h" className="flex flex-wrap items-center gap-2 font-semibold">
            Instagram tayang otomatis
            <span className="badge">beta</span>
            <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${badge}`}>{label}</span>
          </h2>
          <p className="text-sm text-[var(--ink-2)]">{detail}</p>
          {!app && platformAdmin && (
            <p className="mt-1 text-sm text-amber-800">Isi App ID dan App Secret Instagram di <a href="/admin/integrasi" className="underline">Pusat Kendali → Integrasi</a> untuk mengaktifkannya.</p>
          )}
        </div>
      </div>
      {canOpen
        ? <Link href={`${base}/kanal/akun`} className={live ? "btn-ghost" : "btn"}>{cta}</Link>
        : <button className="btn" disabled aria-disabled="true" title="Kalender konten belum aktif di workspace ini">Buka Jadwal tayang</button>}
    </section>
  );
}
