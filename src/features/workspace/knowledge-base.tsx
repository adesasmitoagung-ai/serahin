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
      <div>
        <h1 className="text-xl font-semibold">Knowledge base</h1>
        <p className="text-sm text-neutral-600">
          Bahan yang dipakai tim AI untuk menulis naskah dan video. Isinya hanya bisa dibaca workspace ini, tidak dibagikan ke klien lain.
        </p>
      </div>

      {!hasProduct && (
        <div className="card border-amber-300 bg-amber-50 text-sm text-amber-900">
          Belum ada <b>Info produk</b>. Tanpa info produk, Studio Video belum bisa memproduksi. Cara tercepat: isi form di bawah (cukup 2 menit).
        </div>
      )}

      <section className="card">
        <h2 className="font-semibold">Info produk cepat</h2>
        <p className="text-sm text-neutral-600">Isi nama dan 3–5 fakta yang benar tentang produk. Tim AI hanya memakai fakta yang Anda tulis.</p>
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
        <h2 className="font-semibold">4 dokumen inti</h2>
        <div className="grid gap-3 md:grid-cols-2">
          {KB_CORE.map((c) => (
            <div key={c.kind} className="card space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-medium">{c.title}</h3>
                <span className="badge">{count(c.kind) ? `${count(c.kind)} dokumen` : "belum ada"}</span>
              </div>
              <p className="text-sm text-neutral-600">{c.why}</p>
              <ul className="list-disc pl-5 text-xs text-neutral-500">{c.include.map((x) => <li key={x}>{x}</li>)}</ul>
              <form action={upload} className="flex flex-wrap items-center gap-2">
                <input type="hidden" name="_base" value={base} />
                <input type="hidden" name="kind" value={c.kind} />
                <input type="file" name="file" accept=".pdf,.docx,.txt,.md" required className="text-xs" />
                <button className="btn">Upload</button>
              </form>
              <details>
                <summary className="cursor-pointer text-sm text-neutral-600">atau tulis langsung</summary>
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
        <h2 className="font-semibold">Dokumen lain</h2>
        <p className="text-sm text-neutral-600">Naskah buku, bio/profil, FAQ, atau dokumen pendukung lain (PDF, DOCX, TXT, MD).</p>
        <input type="file" name="file" accept=".pdf,.docx,.txt,.md" required className="text-sm" />
        <select name="kind" className="input max-w-xs">
          {(["book", "bio", "faq", "other"] as KbKind[]).map((k) => <option key={k} value={k}>{KB_KIND_LABEL[k]}</option>)}
        </select>
        <button className="btn">Upload & proses</button>
        {e && <p className="text-sm text-red-600">{e}</p>}
      </form>

      <section className="card">
        <h2 className="mb-2 font-semibold">Semua dokumen</h2>
        {list.length === 0 ? <p className="text-sm text-neutral-500">Belum ada dokumen.</p> : (
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-neutral-500"><tr><th>Dokumen</th><th>Jenis</th><th>Status</th><th>Potongan</th><th></th></tr></thead>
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
