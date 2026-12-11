import { requireTenant } from "@/lib/tenant";
import { uploadKb } from "../actions";

export default async function Kb({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ e?: string }> }) {
  const { slug } = await params;
  const { e } = await searchParams;
  const { supabase, tenant } = await requireTenant(slug);
  const { data: docs } = await supabase.from("kb_documents").select("id, title, kind, status, chunk_count, created_at")
    .eq("tenant_id", tenant.id).order("created_at", { ascending: false });
  return (
    <>
      <h1 className="text-xl font-semibold">Knowledge base</h1>
      <form action={uploadKb.bind(null, slug)} className="card space-y-3">
        <p className="text-sm text-neutral-600">Upload soft copy buku, bio penulis, sinopsis, atau FAQ (PDF, DOCX, TXT, MD). Isinya hanya bisa dibaca tenant ini.</p>
        <input type="file" name="file" accept=".pdf,.docx,.txt,.md" required className="text-sm" />
        <select name="kind" className="input max-w-xs">
          <option value="book">Naskah buku</option><option value="bio">Bio</option><option value="faq">FAQ</option><option value="other">Lainnya</option>
        </select>
        <button className="btn">Upload & proses</button>
        {e && <p className="text-sm text-red-600">{e}</p>}
      </form>
      <section className="card">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-neutral-500"><tr><th>Dokumen</th><th>Jenis</th><th>Status</th><th>Potongan</th></tr></thead>
          <tbody>
            {(docs ?? []).map((d) => (
              <tr key={d.id} className="border-t border-neutral-100">
                <td className="py-1.5">{d.title}</td><td>{d.kind}</td><td><span className="badge">{d.status}</span></td><td>{d.chunk_count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}
