import Link from "next/link";
import { requireAdmin, when } from "@/lib/admin/auth";
import { ActionForm } from "@/components/action-form";
import { updateChangeRequest } from "../console-actions";
import { ErrorNote, PageHeader, Pill } from "../parts";
import { RequestForm } from "./request-form";
import { REQUEST_KIND, REQUEST_STATUS, type RequestRow, type RequestStatus } from "./shared";

const AREA: Record<string, string> = {
  "/admin": "Ringkasan", "/admin/tenant": "Tenant", "/admin/kredit": "Kredit & pemakaian", "/admin/karyawan": "Karyawan AI",
  "/admin/integrasi": "Integrasi & API Key", "/admin/model": "Model bawaan", "/admin/permintaan": "Permintaan perubahan",
};
const areaFrom = (p?: string) => (p ? AREA[p] ?? (p.startsWith("/admin/karyawan/") ? `Karyawan AI · ${p.split("/")[3]}` : p.startsWith("/admin/tenant/") ? "Detail tenant" : p) : "");
const FILTERS: (RequestStatus | "semua")[] = ["semua", "baru", "dikerjakan", "selesai", "ditolak"];

export default async function Permintaan({ searchParams }: { searchParams: Promise<{ area?: string; s?: string }> }) {
  const { supabase } = await requireAdmin();
  const { area, s } = await searchParams;
  const filter = (FILTERS as string[]).includes(s ?? "") ? (s as RequestStatus | "semua") : "semua";
  let q = supabase.from("change_requests").select("*").order("created_at", { ascending: false }).limit(100);
  if (filter !== "semua") q = q.eq("status", filter);
  const { data, error } = await q;
  const rows = (data ?? []) as RequestRow[];
  const paths = rows.map((r) => r.screenshot_path).filter((p): p is string => !!p);
  const { data: signed } = paths.length ? await supabase.storage.from("platform-requests").createSignedUrls(paths, 3600) : { data: [] };
  const url = new Map((signed ?? []).map((x) => [x.path, x.signedUrl]));

  return (
    <>
      <PageHeader title="Permintaan perubahan"
        intro={<>Tulis perubahan tampilan atau fitur yang Bapak mau di serahin, dengan screenshot bila ada. Perubahan yang butuh kode baru kami kerjakan sebagai PR dan Bapak setujui dulu sebelum live. Untuk mengubah gaya bicara, aturan, atau model seorang karyawan AI, buka karyawannya di sidebar: perubahan itu langsung berlaku.</>} />
      <ErrorNote error={error} />

      <section id="baru" className="scroll-mt-6 rounded-2xl border border-[var(--brand-line)] bg-white p-5 md:p-6">
        <h2 className="text-lg font-semibold">Permintaan baru</h2>
        <div className="mt-4"><RequestForm area={areaFrom(area)} pageUrl={area} /></div>
      </section>

      <div className="flex flex-wrap gap-1.5">
        {FILTERS.map((f) => (
          <Link key={f} href={f === "semua" ? "/admin/permintaan" : `/admin/permintaan?s=${f}`}
            className={`rounded-full px-3 py-1.5 text-[13px] ${filter === f ? "bg-[var(--ink)] text-white" : "bg-white text-[var(--ink-2)] ring-1 ring-[var(--brand-line)] hover:bg-[#FAFBFA]"}`}>
            {f === "semua" ? "Semua" : REQUEST_STATUS[f].label}
          </Link>
        ))}
      </div>

      <div className="space-y-3">
        {rows.map((r) => {
          const st = REQUEST_STATUS[r.status];
          const img = r.screenshot_path ? url.get(r.screenshot_path) : undefined;
          return (
            <article key={r.id} id={r.id} className="scroll-mt-6 rounded-2xl border border-[var(--brand-line)] bg-white p-5">
              <div className="flex flex-wrap items-start gap-4">
                {img && (
                  <a href={img} target="_blank" rel="noreferrer" className="shrink-0">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={img} alt="Screenshot permintaan" className="h-24 w-36 rounded-lg border object-cover object-top" />
                  </a>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Pill tone={st.tone}>{st.label}</Pill>
                    <Pill tone="violet">{REQUEST_KIND[r.kind]}</Pill>
                    {r.priority === "tinggi" && <Pill tone="red">Prioritas tinggi</Pill>}
                    <span className="text-xs text-[var(--ink-3)]">{r.area} · {when(r.created_at)}</span>
                  </div>
                  <h3 className="mt-2 text-[15px] font-semibold">{r.title}</h3>
                  {r.body && <p className="mt-1 whitespace-pre-line text-sm text-[var(--ink-2)]">{r.body}</p>}
                  {r.response && <p className="mt-3 rounded-lg bg-[var(--brand-soft)] p-3 text-sm text-[var(--brand-ink)]"><b>Tanggapan tim:</b> {r.response}</p>}
                </div>
              </div>
              <details className="mt-3">
                <summary className="cursor-pointer text-xs text-[var(--ink-3)] hover:text-[var(--ink)]">Ubah status</summary>
                <ActionForm action={updateChangeRequest.bind(null, r.id)} compact className="mt-3 grid gap-3 md:grid-cols-[200px_1fr_auto] md:items-end">
                  <label className="label">Status
                    <select name="status" defaultValue={r.status} className="input">
                      {(Object.keys(REQUEST_STATUS) as RequestStatus[]).map((k) => <option key={k} value={k}>{REQUEST_STATUS[k].label}</option>)}
                    </select>
                  </label>
                  <label className="label">Tanggapan<input name="response" defaultValue={r.response ?? ""} className="input" placeholder="mis. Sudah di PR #26, menunggu persetujuan" /></label>
                </ActionForm>
              </details>
            </article>
          );
        })}
        {!rows.length && <p className="rounded-2xl border border-dashed border-[#C9D3CE] p-8 text-center text-sm text-[var(--ink-3)]">Belum ada permintaan{filter !== "semua" ? " dengan status ini" : ""}.</p>}
      </div>
    </>
  );
}
