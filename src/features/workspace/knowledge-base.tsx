import { FilePicker } from "@/components/file-picker";
import type { WorkspaceCtx } from "@/lib/workspace/context";
import { uploadKb } from "@/app/t/[slug]/actions";
import { addKbText, addProductInfo, deleteKbDocument, retryKbDocument } from "@/app/t/[slug]/kb-actions";
import { ActionForm } from "@/components/action-form";
import { KB_CORE, KB_KIND_LABEL, type KbKind } from "@/lib/kb/templates";

const STATUS: Record<string, string> = { pending: "antre", embedding: "dipelajari", ready: "siap", failed: "gagal" };
const STUCK_MS = 10 * 60_000;
const label = (k: string) => KB_KIND_LABEL[k as KbKind] ?? k;
/** Dokumen gagal, atau belum siap lebih dari 10 menit (proses terhenti), boleh diproses ulang. */
function isStuck(d: { status: string; created_at: string }) {
  return d.status === "failed" || (d.status !== "ready" && Date.now() - new Date(d.created_at).getTime() > STUCK_MS);
}

/** Knowledge base tenant: satu tampilan untuk semua klien; isi dokumen hanya milik tenant ini. */
export async function KnowledgeBaseView({ ctx, searchParams }: { ctx: WorkspaceCtx; searchParams: { e?: string } }) {
  const { slug, base, supabase, tenant, role } = ctx;
  const { e } = searchParams;
  const canDelete = ["owner", "admin"].includes(role);
  const { data: docs } = await supabase.from("kb_documents").select("id, title, kind, status, chunk_count, created_at")
    .eq("tenant_id", tenant.id).order("created_at", { ascending: false });
  const list = docs ?? [];
  const ids = list.map((d) => d.id);
  const { data: firstChunks } = ids.length
    ? await supabase.from("kb_chunks").select("document_id, content").eq("tenant_id", tenant.id).eq("idx", 0).in("document_id", ids)
    : { data: [] as { document_id: string; content: string }[] };
  const preview = new Map((firstChunks ?? []).map((c) => [c.document_id, c.content]));
  const count = (k: KbKind) => list.filter((d) => d.kind === k).length;
  const hasProduct = count("product") > 0;
  const upload = uploadKb.bind(null, slug);

  return (
    <>
      <header>
        <p className="eyebrow">Info bisnis & dokumen</p>
        <h1 className="page-title mt-1">Bahan yang dipelajari tim AI Anda</h1>
        <p className="page-lead">
          Setiap fakta di naskah, caption, dan balasan WhatsApp diambil dari halaman ini. Makin lengkap isinya, makin tepat tulisannya.
          Dokumen hanya dibaca tim Anda sendiri, tidak pernah dipakai untuk bisnis lain.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <span className="chip">{list.length} dokumen tersimpan</span>
          <span className="chip">{KB_CORE.filter((c) => count(c.kind) > 0).length} dari {KB_CORE.length} dokumen inti terisi</span>
        </div>
      </header>

      {!hasProduct && (
        <div className="card border-amber-300 bg-amber-50 text-sm text-amber-900">
          <b>Mulai dari sini:</b> isi Info produk di bawah (sekitar 2 menit). Setelah itu tim bisa langsung membuat video dan naskah untuk produk Anda.
        </div>
      )}

      <section className="card">
        <h2 className="section-title">Info produk cepat</h2>
        <p className="text-sm text-[var(--ink-2)]">Tulis nama produk dan 3–5 fakta yang benar, misalnya ukuran, bahan, harga, cara pakai. Tim AI tidak menambah fakta di luar yang Anda tulis.</p>
        <ActionForm action={addProductInfo.bind(null, slug)} submit="Simpan info produk" className="mt-3 space-y-2">
          <input name="name" required maxLength={160} placeholder="Nama produk (wajib)" className="input" />
          <input name="link" type="url" maxLength={500} placeholder="Link toko / halaman produk (opsional)" className="input" />
          {[1, 2, 3, 4, 5].map((i) => (
            <input key={i} name="fact" maxLength={400} required={i === 1}
              placeholder={i === 1 ? "Fakta 1 (wajib), mis. ukuran, bahan, manfaat, harga" : `Fakta ${i} (opsional)`} className="input" />
          ))}
        </ActionForm>
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="section-title">4 dokumen inti</h2>
          <p className="text-sm text-[var(--ink-2)]">Unggah file yang sudah ada, atau ketik langsung. Format PDF, DOCX, TXT, atau MD.</p>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          {KB_CORE.map((c) => (
            <div key={c.kind} className="card space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-semibold">{c.title}</h3>
                {count(c.kind) ? <span className="badge">{count(c.kind)} dokumen</span> : <span className="chip">Belum diisi</span>}
              </div>
              <p className="text-sm text-[var(--ink-2)]">{c.why}</p>
              <ul className="list-disc pl-5 text-xs text-[var(--ink-3)]">{c.include.map((x) => <li key={x}>{x}</li>)}</ul>
              <form action={upload} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                <input type="hidden" name="_base" value={base} />
                <input type="hidden" name="kind" value={c.kind} />
                <FilePicker name="file" accept=".pdf,.docx,.txt,.md" required compact label={`Pilih file ${c.title.toLowerCase()}`} hint="PDF, DOCX, TXT, atau MD" />
                <button className="btn">Unggah</button>
              </form>
              <details>
                <summary className="cursor-pointer text-sm font-medium text-[var(--brand)]">Tidak punya file? Ketik langsung</summary>
                <ActionForm action={addKbText.bind(null, slug)} submit="Simpan" className="mt-2 space-y-2">
                  <input type="hidden" name="kind" value={c.kind} />
                  <input name="title" maxLength={200} placeholder={`Judul (opsional), mis. ${c.title}`} className="input" />
                  <textarea name="text" required rows={6} className="input" placeholder={c.include.join("\n")} />
                </ActionForm>
              </details>
            </div>
          ))}
        </div>
      </section>

      <form action={upload} className="card space-y-3">
        <input type="hidden" name="_base" value={base} />
        <h2 className="section-title">Dokumen lain</h2>
        <p className="text-sm text-[var(--ink-2)]">FAQ pelanggan, profil bisnis, naskah buku, atau dokumen pendukung lain.</p>
        <FilePicker name="file" accept=".pdf,.docx,.txt,.md" required hint="PDF, DOCX, TXT, atau MD" />
        <label className="label">Jenis dokumen<select name="kind" className="input max-w-xs">
          {(["book", "bio", "faq", "other"] as KbKind[]).map((k) => <option key={k} value={k}>{KB_KIND_LABEL[k]}</option>)}
        </select></label>
        <button className="btn">Unggah dokumen</button>
        {e && <p className="text-sm text-red-600">{e}</p>}
      </form>

      <section className="card">
        <h2 className="section-title mb-2">Semua dokumen</h2>
        {list.length === 0 ? <p className="text-sm text-[var(--ink-3)]">Belum ada dokumen. Mulai dari Info produk cepat di atas.</p> : (
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-[var(--ink-3)]"><tr><th className="py-2">Dokumen</th><th>Jenis</th><th>Status</th><th><span title="Jumlah bagian yang sudah dipelajari tim">Bagian dipelajari</span></th><th></th></tr></thead>
            <tbody>
              {list.map((d) => {
                const stuck = isStuck(d);
                const pv = preview.get(d.id);
                return (
                  <tr key={d.id} className="border-t border-neutral-100 align-top">
                    <td className="py-1.5">
                      {pv ? (
                        <details><summary className="cursor-pointer">{d.title}</summary>
                          <p className="mt-1 whitespace-pre-line text-xs text-neutral-500">{pv.slice(0, 400)}{pv.length > 400 ? "…" : ""}</p>
                        </details>
                      ) : d.title}
                    </td>
                    <td>{label(d.kind)}</td>
                    <td><span className="badge">{STATUS[d.status] ?? d.status}</span></td>
                    <td>{d.chunk_count}</td>
                    <td className="space-x-2 whitespace-nowrap text-right">
                      {stuck && (
                        <form action={retryKbDocument.bind(null, slug, d.id)} className="inline">
                          <button className="text-xs underline">Proses ulang</button>
                        </form>
                      )}
                      {canDelete && (
                        <details className="inline-block text-left">
                          <summary className="cursor-pointer text-xs text-red-600 underline">Hapus</summary>
                          <form action={deleteKbDocument.bind(null, slug, d.id)} className="mt-1">
                            <button className="text-xs text-red-700">Ya, hapus dokumen ini</button>
                          </form>
                        </details>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
