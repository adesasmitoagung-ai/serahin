import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin, rupiah } from "@/lib/admin/auth";
import type { Analysis } from "@/lib/video-analysis/prompt";
import { applyInsightToKb, setInsightStatus } from "../actions";

type Insight = { id: string; kind: string; title: string; detail: Record<string, unknown>; score: number; status: string; applied_tenant: string | null };

const KINDS: { kind: string; label: string; hint: string }[] = [
  { kind: "karyawan_ai", label: "Jualan karyawan AI", hint: "Angle konten atau iklan untuk menjual karyawan AI serahin." },
  { kind: "layanan", label: "Layanan / paket", hint: "Paket yang bisa ditawarkan ke klien." },
  { kind: "produk_digital", label: "Produk digital", hint: "Ide produk yang bisa dijual serahin sendiri." },
  { kind: "kb", label: "Tambahan knowledge base", hint: "Pengetahuan siap pakai. Kirim ke KB workspace yang cocok." },
];

const s = (v: unknown) => (v === undefined || v === null ? "" : String(v));

export default async function AnalisaDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; e?: string }> }) {
  const [{ id }, { ok, e }] = await Promise.all([params, searchParams]);
  const { supabase } = await requireAdmin();
  const [{ data: row }, { data: tenants }] = await Promise.all([
    supabase.from("video_analyses").select("id, url, platform, note, status, source, analysis, route, model, input_tokens, output_tokens, cost_idr, credits_equiv, created_at, video_insights(id, kind, title, detail, score, status, applied_tenant)")
      .eq("id", id).maybeSingle(),
    supabase.rpc("admin_tenant_options"),
  ]);
  if (!row) notFound();
  const a = (row.analysis ?? null) as Analysis | null;
  const src = (row.source ?? {}) as { title?: string; caption?: string; author?: string; views?: number | null; likes?: number | null; durationS?: number | null };
  const insights = ((row.video_insights ?? []) as Insight[]).sort((x, y) => y.score - x.score);
  const tenantName = new Map(((tenants ?? []) as { id: string; name: string }[]).map((t) => [t.id, t.name]));

  return (
    <main className="mx-auto max-w-5xl space-y-5 p-6">
      <Link href="/admin/analisa-video" className="text-xs text-[var(--ink-3)] hover:text-[var(--brand)]">← semua analisa</Link>
      <header className="space-y-1">
        <h1 className="text-xl font-semibold">{src.title || src.author || "Analisa video"}</h1>
        <p className="text-xs text-[var(--ink-3)]">
          <a href={row.url} target="_blank" rel="noreferrer" className="hover:underline">{row.url}</a>
          {src.author && <> · {src.author}</>}
          {src.durationS != null && <> · {src.durationS} detik</>}
          {src.views != null && <> · {Number(src.views).toLocaleString("id-ID")} tayangan</>}
          {src.likes != null && <> · {Number(src.likes).toLocaleString("id-ID")} suka</>}
        </p>
        <p className="text-xs text-[var(--ink-3)]">
          Biaya {rupiah(row.cost_idr)} · setara {row.credits_equiv} kredit untuk klien · {row.model} lewat {row.route} · {row.input_tokens + row.output_tokens} token
        </p>
        {row.note && <p className="text-sm text-[var(--ink-2)]">Catatan: {row.note}</p>}
      </header>

      {ok && <p className="card border-emerald-200 bg-emerald-50 text-sm text-emerald-800">{ok}</p>}
      {e && <p className="card border-red-200 bg-red-50 text-sm text-red-700">{e}</p>}

      {!a ? <p className="card text-sm">Analisa belum selesai.</p> : (
        <>
          <section className="card space-y-3 text-sm">
            <h2 className="h2">Isi video</h2>
            <p>{a.ringkasan}</p>
            <div className="grid gap-3 md:grid-cols-3">
              <div><p className="label">Skor hook</p><p className="text-lg font-semibold">{a.skor.hook}</p></div>
              <div><p className="label">Kejelasan pesan</p><p className="text-lg font-semibold">{a.skor.kejelasan_pesan}</p></div>
              <div><p className="label">Potensi jualan</p><p className="text-lg font-semibold">{a.skor.potensi_jualan}</p></div>
            </div>
            {a.hook.teks && <p><b>Hook ({a.hook.detik || "awal"}):</b> “{a.hook.teks}”. {a.hook.kenapa_berhasil}</p>}
            {a.audiens && <p><b>Audiens:</b> {a.audiens}</p>}
            {a.cta && <p><b>CTA:</b> {a.cta}</p>}
            {a.teknik_persuasi.length > 0 && <p><b>Teknik meyakinkan:</b> {a.teknik_persuasi.join(" · ")}</p>}
            {a.masalah_audiens.length > 0 && <p><b>Masalah yang disentuh:</b> {a.masalah_audiens.join(" · ")}</p>}
            {a.struktur.length > 0 && (
              <ol className="space-y-1 border-l-2 border-[var(--brand-line)] pl-3">
                {a.struktur.map((b, i) => <li key={i}><span className="text-xs text-[var(--ink-3)]">{b.waktu}</span> <b>{b.bagian}</b>: {b.isi}</li>)}
              </ol>
            )}
            {a.transkrip_ringkas && (
              <details><summary className="cursor-pointer text-[var(--brand)]">Transkrip ringkas</summary><p className="mt-2 whitespace-pre-wrap text-[var(--ink-2)]">{a.transkrip_ringkas}</p></details>
            )}
            {a.skor.catatan && <p className="text-xs text-[var(--ink-3)]">{a.skor.catatan}</p>}
          </section>

          {KINDS.map(({ kind, label, hint }) => {
            const items = insights.filter((i) => i.kind === kind);
            return (
              <section key={kind} className="card space-y-3">
                <div><h2 className="h2">{label} ({items.length})</h2><p className="text-xs text-[var(--ink-3)]">{hint}</p></div>
                {items.length === 0 && <p className="text-sm text-[var(--ink-3)]">Video ini tidak cocok untuk bagian ini.</p>}
                {items.map((i) => (
                  <article key={i.id} className={`rounded-xl border border-[var(--brand-line)] p-3 text-sm ${i.status === "diabaikan" ? "opacity-50" : ""}`}>
                    <div className="flex flex-wrap items-center gap-2">
                      <b>{i.title}</b>
                      <span className="badge">skor {i.score}</span>
                      {i.status === "dipakai" && <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs text-emerald-800">dipakai{i.applied_tenant ? ` di ${tenantName.get(i.applied_tenant) ?? "workspace"}` : ""}</span>}
                    </div>
                    <InsightBody kind={kind} d={i.detail} />
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      {kind === "kb" && i.status !== "dipakai" && (
                        <form action={applyInsightToKb.bind(null, row.id, i.id)} className="flex items-center gap-2">
                          <select name="tenant" required className="input mt-0 w-auto py-1 text-xs" defaultValue="">
                            <option value="" disabled>Pilih workspace</option>
                            {((tenants ?? []) as { id: string; name: string }[]).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                          </select>
                          <button className="btn px-3 py-1 text-xs">Kirim ke KB</button>
                        </form>
                      )}
                      {kind !== "kb" && i.status !== "dipakai" && (
                        <form action={setInsightStatus.bind(null, row.id, i.id, "dipakai")}><button className="btn-ghost px-3 py-1 text-xs">Tandai dipakai</button></form>
                      )}
                      {i.status !== "diabaikan"
                        ? <form action={setInsightStatus.bind(null, row.id, i.id, "diabaikan")}><button className="btn-ghost px-3 py-1 text-xs">Abaikan</button></form>
                        : <form action={setInsightStatus.bind(null, row.id, i.id, "baru")}><button className="btn-ghost px-3 py-1 text-xs">Kembalikan</button></form>}
                    </div>
                  </article>
                ))}
              </section>
            );
          })}
        </>
      )}
    </main>
  );
}

function InsightBody({ kind, d }: { kind: string; d: Record<string, unknown> }) {
  const line = (label: string, v: unknown) => (s(v) ? <p className="mt-1"><span className="text-[var(--ink-3)]">{label}:</span> {s(v)}</p> : null);
  if (kind === "karyawan_ai") return <>{line("Karyawan", [d.nama, d.peran].filter(Boolean).join(", "))}{line("Kenapa", d.alasan)}{line("Cara jual", d.cara_jual)}{line("Contoh hook iklan", d.contoh_hook_iklan)}</>;
  if (kind === "layanan") return <>{line("Paket", d.nama_paket)}{line("Kenapa", d.alasan)}{line("Isi paket", d.paket_usulan)}</>;
  if (kind === "produk_digital") return <>{line("Format", d.format)}{line("Isi", d.isi)}{Number(d.harga_usulan_idr) > 0 && line("Harga usulan", `Rp${Number(d.harga_usulan_idr).toLocaleString("id-ID")}`)}{line("Kenapa", d.alasan)}</>;
  return <>{line("Cocok untuk", d.cocok_untuk)}<p className="mt-1 whitespace-pre-wrap text-[var(--ink-2)]">{s(d.isi)}</p></>;
}
