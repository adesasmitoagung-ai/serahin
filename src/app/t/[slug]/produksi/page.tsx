import { requireTenant } from "@/lib/tenant";
import { attachManualAsset, sampleVideo } from "../actions";
import type { TScript } from "@/lib/agents/contracts";

export default async function Produksi({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { supabase, tenant, role } = await requireTenant(slug);
  const { data: assets } = await supabase.from("assets")
    .select("id, kind, provider, status, url, created_at, content_items(hook, format, script)")
    .eq("tenant_id", tenant.id).order("created_at", { ascending: false }).limit(80);
  return (
    <>
      <div><div className="eyebrow">Studio</div><h1 className="text-xl font-semibold">Produksi video & visual</h1></div>
      <p className="text-sm text-neutral-600">Video AI dirender otomatis lewat APIMart (Veo 3.1 Lite, 9:16) lalu disimpan permanen di storage tenant. Video AI Twin (wajah & suara penulis) memakai HeyGen setelah avatar siap. Format lain (quote, carousel, gambar, story) dibuat operator dari brief, lalu link file final ditempel di sini.</p>
      {(role === "owner" || role === "admin") && (
        <form action={sampleVideo.bind(null, slug)} className="card space-y-2 text-sm">
          <h2 className="h2">Buat contoh video AI</h2>
          <input name="title" required maxLength={200} placeholder="Judul, misal: Teaser launch FIGHT FOR IT" className="input" />
          <textarea name="brief" required minLength={20} maxLength={2000} rows={3} className="input"
            placeholder="Gambarkan suasana, adegan, dan emosi yang diinginkan. Tidak perlu naskah buku." />
          <p className="text-xs text-neutral-500">Satu klip 8 detik 720p, sekitar Rp5 ribu. Tidak dipublikasikan otomatis.</p>
          <button className="btn">Buat contoh</button>
        </form>
      )}
      <div className="space-y-3">
        {(assets ?? []).map((a) => {
          const item = a.content_items as unknown as { hook: string; format: string; script: TScript } | null;
          return (
            <div key={a.id} className="card space-y-2 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="badge">{item?.format}</span><span className="badge">{a.provider}</span>
                <span className={`badge ${a.status === "failed" ? "bg-red-100 text-red-700" : a.status === "ready" ? "bg-green-100 text-green-800" : ""}`}>{a.status}</span>
                <span className="font-medium">{item?.hook}</span>
              </div>
              {a.provider === "apimart" && a.status === "ready" && a.url && (
                <video src={a.url} controls playsInline preload="metadata" className="w-full max-w-xs rounded-xl border border-neutral-200" />
              )}
              {a.url && <a href={a.url} target="_blank" className="text-blue-700 underline">Buka file</a>}
              {a.provider === "manual" && a.status !== "ready" && (
                <>
                  <p className="text-neutral-600"><b>Brief:</b> {item?.script?.visual_brief}</p>
                  {item?.script?.slides?.length ? <ol className="list-decimal pl-5">{item.script.slides.map((x, k) => <li key={k}>{x}</li>)}</ol> : null}
                  <form action={attachManualAsset.bind(null, slug, a.id)} className="flex gap-2">
                    <input name="url" required placeholder="https://… (Drive/Canva/Storage)" className="input" />
                    <button className="btn">Tandai siap</button>
                  </form>
                </>
              )}
            </div>
          );
        })}
        {!assets?.length && <p className="text-sm text-neutral-500">Belum ada produksi. Approve konten dulu.</p>}
      </div>
    </>
  );
}
