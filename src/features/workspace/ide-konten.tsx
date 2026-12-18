import Link from "next/link";
import type { WorkspaceCtx } from "@/lib/workspace/context";
import { ActionForm } from "@/components/action-form";
import { canMakeVideo } from "@/lib/workspace/features";
import { AutoRefresh } from "@/components/office";
import { recommend, type MasterVM, type Selection } from "@/lib/content/recommend";
import { IdeKontenGenerator } from "./ide-konten-generator";
import { IdeKontenHasil, type PackageOutput } from "./ide-konten-hasil";
import {
  addMaster, requestDiscovery, requestPackage, savePerformance, setPackageStatus, toggleFavorite, toggleMaster,
} from "@/app/t/[slug]/ide-konten-actions";

/**
 * Ide konten AI (Content Intelligence): dashboard, generator 6 langkah, temukan ide, hasil paket, library,
 * angle, persona, dan performa manual. Semua daftar pilihan dibaca dari content_masters (tidak ditanam di kode).
 * Bagian yang belum punya mesin tetap tampil dengan label Belum aktif / Belum terhubung.
 */
type Pkg = {
  id: string; parent_id: string | null; mode: string; status: string; title: string | null; funnel: string | null;
  objective_key: string | null; angle_key: string | null; persona_key: string | null; format_key: string | null;
  platform: string | null; duration: number | null; output: Record<string, unknown> | null; qc: { issues?: { severity: string; detail: string }[] } | null;
  favorite: boolean; performance: Record<string, unknown>; error: string | null; created_at: string; inputs: Record<string, unknown>;
};
type SP = { v?: string; id?: string; q?: string; s?: string; objective?: string; funnel?: string; angle?: string; persona?: string; format?: string };

const STATUS_LABEL: Record<string, string> = { antri: "Sedang dibuat", dibuat: "Sedang dibuat", draf: "Draf", disetujui: "Disetujui", produksi: "Produksi", tayang: "Tayang", arsip: "Arsip", gagal: "Gagal" };
const STATUS_CLS: Record<string, string> = { draf: "bg-amber-50 text-amber-900", disetujui: "bg-green-50 text-green-800", produksi: "bg-blue-50 text-blue-800", tayang: "bg-[var(--brand-soft)] text-[var(--brand-ink)]", arsip: "bg-gray-100 text-gray-600", gagal: "bg-red-50 text-red-700", antri: "bg-gray-100 text-gray-700", dibuat: "bg-gray-100 text-gray-700" };
const SCREENS = [["dashboard", "Dashboard"], ["buat", "Buat paket video"], ["temukan", "Temukan ide"], ["library", "Library konten"], ["angle", "Angle"], ["persona", "Persona"], ["performa", "Performa"]] as const;
const CREDITS = "sekitar 80 kredit per paket (dihitung dari pemakaian AI yang sebenarnya)";
const fmtDate = (s: string) => new Date(s).toLocaleDateString("id-ID", { day: "numeric", month: "short", timeZone: "Asia/Jakarta" });
const Badge = ({ status }: { status: string }) => <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_CLS[status] ?? ""}`}>{STATUS_LABEL[status] ?? status}</span>;

export async function IdeKontenView({ ctx, sp }: { ctx: WorkspaceCtx; sp: SP }) {
  const { slug, base, supabase, tenant, role } = ctx;
  const screen = SCREENS.some(([k]) => k === sp.v) || sp.v === "hasil" ? sp.v! : "dashboard";
  const editor = ["owner", "admin"].includes(role);
  const approver = ["owner", "admin", "approver"].includes(role);
  const studioOn = canMakeVideo(ctx.active, ctx.features);

  const [{ data: mrows }, { data: prows }, { data: cfg }] = await Promise.all([
    supabase.from("content_masters").select("id, tenant_id, kind, key, label, data, source, active, sort").order("sort"),
    supabase.from("content_packages").select("*").eq("tenant_id", tenant.id).order("created_at", { ascending: false }).limit(200),
    supabase.from("tenant_config").select("branding").eq("tenant_id", tenant.id).single(),
  ]);
  // Baris tenant menimpa templat platform dengan kind+key yang sama.
  const merged = new Map<string, MasterVM>();
  for (const m of (mrows ?? []) as { id: string; tenant_id: string | null; kind: string; key: string; label: string; data: Record<string, unknown>; source: string; active: boolean }[]) {
    const k = `${m.kind}:${m.key}`;
    if (m.tenant_id || !merged.has(k)) merged.set(k, { id: m.id, kind: m.kind, key: m.key, label: m.label, data: m.data ?? {}, source: m.source, tenant: !!m.tenant_id, active: m.active });
  }
  const masters = [...merged.values()];
  const label = (kind: string, key: string | null) => (key ? masters.find((m) => m.kind === kind && m.key === key)?.label ?? key : "-");
  const pkgs = (prows ?? []) as Pkg[];
  const packages = pkgs.filter((p) => p.mode !== "discovery");
  const launchDate = typeof (cfg?.branding as Record<string, unknown> | null)?.launch_date === "string" ? String((cfg!.branding as Record<string, unknown>).launch_date) : null;
  const rec = recommend(masters, launchDate, new Date());
  const busy = pkgs.some((p) => p.status === "antri");
  const meta = (p: Pkg) => [label("platform", p.platform), p.duration ? `${p.duration} dtk` : "", label("angle", p.angle_key), fmtDate(p.created_at)].filter((x) => x && x !== "-").join(" · ");
  // "Kirim ke Studio": konsep terpilih + hook pertama jadi arahan di wizard Studio; bahan tetap dari KB tenant ini.
  const toStudio = (p: Pkg) => {
    const o = (p.output ?? {}) as PackageOutput;
    const c = o.strategy?.concepts?.[o.strategy?.recommended ?? 0] ?? o.strategy?.concepts?.[0];
    const hook = o.script?.hook ?? o.strategy?.hooks?.[0]?.text;
    const brief = [o.title && `Judul: ${o.title}`, c && `Konsep: ${c.name} — ${c.idea}`, hook && `Hook: ${hook}`, o.script?.cta && `CTA: ${o.script.cta}`]
      .filter(Boolean).join("\n").slice(0, 600);
    const q = new URLSearchParams({ mode: "produk", brief, duration: String(p.duration ?? 30) });
    return `${base}/produksi/buat?${q}`;
  };
  const go = (v: string, extra = "") => `${base}/ide-konten?v=${v}${extra}`;

  const nav = (
    <nav aria-label="Bagian Ide konten" className="flex flex-wrap gap-1 border-b border-[var(--brand-line)]">
      {SCREENS.map(([k, l]) => (
        <Link key={k} href={go(k)} aria-current={screen === k ? "page" : undefined}
          className={`-mb-px border-b-2 px-3 py-2 text-sm ${screen === k ? "border-[var(--brand)] font-semibold text-[var(--brand)]" : "border-transparent text-[var(--ink-2)] hover:text-[var(--brand)]"}`}>{l}</Link>
      ))}
    </nav>
  );
  const header = (
    <header>
      <div className="eyebrow">Konten</div>
      <h1 className="page-title">Ide konten AI</h1>
      <p className="mt-1 max-w-3xl text-sm text-[var(--ink-3)]">
        Arif menyusun strategi, konsep, dan hook; Sekar menulis naskah, storyboard, prompt visual, voice-over, dan caption.
        Semua fakta, kutipan, dan testimoni hanya diambil dari dokumen di Info bisnis & dokumen.
      </p>
    </header>
  );

  // ---------------------------------------------------------------- dashboard
  if (screen === "dashboard") {
    const [{ data: docs }, { data: rules }, { data: syn }, { data: credit }] = await Promise.all([
      supabase.from("kb_documents").select("id").eq("tenant_id", tenant.id).eq("status", "ready"),
      supabase.from("claim_rules").select("id").eq("tenant_id", tenant.id).eq("active", true),
      supabase.from("intake_answers").select("answer").eq("tenant_id", tenant.id).eq("question_key", "book_synopsis").maybeSingle(),
      supabase.rpc("tenant_credit_status", { p_tenant: tenant.id }),
    ]);
    const c = ((credit ?? []) as { quota: number | null; used: number }[])[0];
    const sources = [
      { l: "Dokumen siap dipakai", ok: !!docs?.length, v: docs?.length ? `${docs.length} dokumen` : "Belum ada", href: `${base}/kb` },
      { l: "Tanggal launch", ok: !!launchDate, v: launchDate ?? "Belum diisi", href: `${base}/launch` },
      { l: "Sinopsis", ok: !!String(syn?.answer ?? "").trim(), v: String(syn?.answer ?? "").trim() ? "Terisi" : "Belum diisi", href: `${base}/launch` },
      { l: "Aturan klaim", ok: !!rules?.length, v: rules?.length ? `${rules.length} aktif` : "Belum diisi", href: `${base}/aturan` },
    ];
    const stats = [
      { l: "Paket dibuat", v: packages.filter((p) => p.output).length },
      { l: "Menunggu dicek", v: packages.filter((p) => p.status === "draf").length },
      { l: "Sudah tayang", v: packages.filter((p) => p.status === "tayang").length },
      { l: "Kredit bulan ini", v: c ? `${Math.round(Number(c.used))}${c.quota ? ` / ${c.quota}` : ""}` : "-" },
    ];
    return (
      <>
        {header}{nav}{busy && <AutoRefresh every={6000} />}
        <section className="card flex flex-wrap items-center gap-4">
          <div className="min-w-0 flex-1">
            <h2 className="section-title">{rec.days === null ? "Tanggal launch belum diisi" : rec.days > 0 ? `${rec.days} hari menuju launch` : rec.days === 0 ? "Hari ini launch" : "Sesudah launch"}</h2>
            <p className="text-sm text-[var(--ink-3)]">Tahap funnel yang disarankan sekarang: <b>{label("funnel", rec.funnel)}</b>.</p>
          </div>
          <Link href={go("buat")} className="btn">Buat paket video</Link>
          <Link href={go("temukan")} className="btn-ghost">Temukan ide</Link>
        </section>
        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {stats.map((s) => <div key={s.l} className="card"><div className="text-xs text-[var(--ink-3)]">{s.l}</div><div className="text-2xl font-semibold">{s.v}</div></div>)}
        </section>
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="card space-y-2">
            <h2 className="section-title">Sumber fakta</h2>
            <ul className="divide-y divide-[var(--brand-line)] text-sm">
              {sources.map((s) => (
                <li key={s.l} className="flex items-center justify-between gap-3 py-2">
                  <Link href={s.href} className="hover:text-[var(--brand)]">{s.l}</Link>
                  <span className={`rounded-full px-2 py-0.5 text-xs ${s.ok ? "bg-green-50 text-green-800" : "bg-amber-50 text-amber-900"}`}>{s.v}</span>
                </li>
              ))}
            </ul>
          </section>
          <section className="card space-y-2">
            <div className="flex items-center justify-between"><h2 className="section-title">Paket terbaru</h2><Link href={go("library")} className="text-sm text-[var(--brand)]">Lihat semua</Link></div>
            {!packages.length && <p className="text-sm text-[var(--ink-3)]">Belum ada paket. Mulai dari Buat paket video.</p>}
            <ul className="divide-y divide-[var(--brand-line)] text-sm">
              {packages.slice(0, 5).map((p) => (
                <li key={p.id} className="flex items-center gap-3 py-2">
                  <Link href={go("hasil", `&id=${p.id}`)} className="min-w-0 flex-1 hover:text-[var(--brand)]"><b>{p.title ?? "Paket baru"}</b><span className="block text-xs text-[var(--ink-3)]">{meta(p)}</span></Link>
                  <Badge status={p.status} />
                </li>
              ))}
            </ul>
          </section>
        </div>
      </>
    );
  }

  // ---------------------------------------------------------------- generator
  if (screen === "buat") {
    const pre = Object.fromEntries((["objective", "funnel", "angle", "persona", "format"] as const).filter((k) => sp[k] && /^[a-z0-9_-]{1,41}$/.test(sp[k]!)).map((k) => [k, sp[k]!]));
    const initial: Selection = { ...rec.all, ...pre };
    return (
      <>
        {header}{nav}
        <IdeKontenGenerator masters={masters} rec={rec.steps} initial={initial} action={requestPackage.bind(null, slug)} base={base} credits={CREDITS} />
      </>
    );
  }

  // ---------------------------------------------------------------- temukan ide (mode 2)
  if (screen === "temukan") {
    const disc = pkgs.filter((p) => p.mode === "discovery");
    const last = disc[0];
    const ideas = ((last?.output?.ideas ?? []) as { title: string; objective: string; funnel: string; angle: string; persona: string; format: string; hook: string; why: string; new_angle: { label: string } | null }[]);
    return (
      <>
        {header}{nav}{busy && <AutoRefresh every={6000} />}
        <section className="card space-y-3">
          <h2 className="section-title">Biar AI mencari ide</h2>
          <p className="text-sm text-[var(--ink-3)]">Arif membaca dokumen, angle, persona, jarak ke launch, dan paket yang sudah dibuat, lalu mengusulkan 3 sampai 5 ide. Perkiraan biaya sekitar 30 kredit.</p>
          <ActionForm action={requestDiscovery.bind(null, slug)} submit="Temukan ide" compact>
            <label className="label">Arahan (opsional)
              <input name="note" maxLength={500} className="input" placeholder="Misalnya: fokus ke hadiah akhir tahun" />
            </label>
          </ActionForm>
        </section>
        {last && last.status === "antri" && <p className="card text-sm">Arif sedang mencari ide…{last.error ? ` Percobaan terakhir gagal: ${last.error}` : ""}</p>}
        {last && last.status === "gagal" && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">Pencarian ide gagal: {last.error}</p>}
        {!!ideas.length && (
          <section className="grid gap-3 lg:grid-cols-2">
            {ideas.map((i) => (
              <article key={i.title} className="card space-y-2 text-sm">
                <h3 className="font-semibold">{i.title}</h3>
                <p className="text-xs text-[var(--ink-3)]">{[label("funnel", i.funnel), i.new_angle ? `${i.new_angle.label} (angle baru dari AI)` : label("angle", i.angle), label("persona", i.persona), label("format", i.format)].join(" · ")}</p>
                <p><b>Hook:</b> {i.hook}</p>
                <p className="text-[var(--ink-2)]">{i.why}</p>
                <Link className="btn-ghost inline-block" href={go("buat", `&objective=${i.objective}&funnel=${i.funnel}&angle=${i.angle}&persona=${i.persona}&format=${i.format}`)}>Pakai ide ini</Link>
              </article>
            ))}
          </section>
        )}
        {!disc.length && <p className="text-sm text-[var(--ink-3)]">Belum pernah mencari ide.</p>}
      </>
    );
  }

  // ---------------------------------------------------------------- hasil satu paket
  if (screen === "hasil") {
    const p = packages.find((x) => x.id === sp.id) ?? packages[0];
    if (!p) return <>{header}{nav}<p className="text-sm text-[var(--ink-3)]">Belum ada paket.</p></>;
    const issues = p.qc?.issues ?? [];
    const hookTypes = Object.fromEntries(masters.filter((m) => m.kind === "hook_type").map((m) => [m.key, m.label]));
    const next = [["disetujui", "Setujui"], ["produksi", "Tandai produksi"], ["tayang", "Tandai tayang"], ["arsip", "Arsipkan"], ["draf", "Kembalikan ke draf"]] as const;
    return (
      <>
        {header}{nav}{p.status === "antri" && <AutoRefresh every={6000} />}
        <section className="card space-y-3">
          <div className="flex flex-wrap items-start gap-3">
            <div className="min-w-0 flex-1">
              <h2 className="section-title">{p.title ?? "Paket sedang dibuat"}</h2>
              <p className="text-xs text-[var(--ink-3)]">{[label("objective", p.objective_key), label("funnel", p.funnel), label("persona", p.persona_key), label("format", p.format_key), meta(p)].filter((x) => x !== "-").join(" · ")}{p.parent_id ? " · variasi" : ""}</p>
            </div>
            <Badge status={p.status} />
            {p.output && (
              <form action={toggleFavorite.bind(null, slug, p.id, !p.favorite)}><button className="btn-ghost !py-1.5 text-xs">{p.favorite ? "★ Favorit" : "☆ Jadikan favorit"}</button></form>
            )}
          </div>
          {p.status === "antri" && <p className="text-sm">Arif dan Sekar sedang menyusun paket ini, biasanya 1–3 menit.{p.error ? ` Percobaan terakhir gagal: ${p.error}` : ""}</p>}
          {p.status === "gagal" && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">Paket gagal dibuat: {p.error}</p>}
          {!!issues.length && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
              <b>Perlu dicek sebelum dipakai:</b>
              <ul className="ml-5 list-disc">{issues.map((i, k) => <li key={k}>{i.detail}</li>)}</ul>
            </div>
          )}
          {p.output && (
            <div className="flex flex-wrap items-center gap-2 border-t border-[var(--brand-line)] pt-3">
              {next.filter(([s]) => s !== p.status && (approver || !["disetujui", "produksi", "tayang"].includes(s))).map(([s, l]) => (
                <form key={s} action={setPackageStatus.bind(null, slug, p.id, s)}><button className="btn-ghost !py-1.5 text-xs">{l}</button></form>
              ))}
              {studioOn
                ? <Link href={toStudio(p)} className="btn !py-1.5 text-xs">Kirim ke Studio video →</Link>
                : <button type="button" className="btn-ghost !py-1.5 text-xs" disabled title="Studio video belum aktif di workspace ini">Kirim ke Studio video · Studio belum aktif</button>}
            </div>
          )}
        </section>
        {p.output && <section className="card"><IdeKontenHasil out={p.output as PackageOutput} hookTypes={hookTypes} /></section>}
        {p.output && (
          <section className="card space-y-3">
            <h2 className="section-title">Buat variasi</h2>
            <p className="text-sm text-[var(--ink-3)]">Paket baru dengan pilihan yang sama dan hook berbeda. Ubah satu hal lewat arahan, misalnya persona atau nada. Perkiraan {CREDITS}.</p>
            <ActionForm action={requestPackage.bind(null, slug)} submit="Buat variasi" compact>
              <input type="hidden" name="_base" value={base} />
              <input type="hidden" name="parent" value={p.id} />
              {(["objective_key", "funnel", "angle_key", "persona_key", "format_key", "platform"] as const).map((k) => (
                <input key={k} type="hidden" name={k.replace("_key", "")} value={String(p[k] ?? "")} />
              ))}
              <input type="hidden" name="duration" value={String(p.duration ?? 30)} />
              <label className="label">Arahan variasi
                <input name="note" maxLength={500} className="input" placeholder="Misalnya: versi lebih santai untuk mahasiswa" />
              </label>
            </ActionForm>
          </section>
        )}
      </>
    );
  }

  // ---------------------------------------------------------------- library
  if (screen === "library") {
    const q = (sp.q ?? "").toLowerCase().slice(0, 80);
    const filt = sp.s ?? "semua";
    const list = packages.filter((p) => (filt === "semua" ? p.status !== "arsip" : filt === "favorit" ? p.favorite : p.status === filt)
      && `${p.title ?? ""} ${label("angle", p.angle_key)} ${label("persona", p.persona_key)}`.toLowerCase().includes(q));
    const filters = [["semua", "Semua"], ["favorit", "Favorit"], ["draf", "Draf"], ["disetujui", "Disetujui"], ["produksi", "Produksi"], ["tayang", "Tayang"], ["arsip", "Arsip"], ["gagal", "Gagal"]];
    return (
      <>
        {header}{nav}{busy && <AutoRefresh every={6000} />}
        <form className="flex flex-wrap items-end gap-2" action={`${base}/ide-konten`}>
          <input type="hidden" name="v" value="library" />
          <input type="hidden" name="s" value={filt} />
          <label className="label min-w-60 flex-1">Cari<input name="q" defaultValue={sp.q ?? ""} className="input" placeholder="Judul, angle, atau persona" /></label>
          <button className="btn-ghost">Cari</button>
        </form>
        <div className="flex flex-wrap gap-1">
          {filters.map(([k, l]) => (
            <Link key={k} href={go("library", `&s=${k}${sp.q ? `&q=${encodeURIComponent(sp.q)}` : ""}`)} className={`chip ${filt === k ? "!border-[var(--brand)] !bg-[var(--brand-soft)]" : ""}`}>{l}</Link>
          ))}
        </div>
        <section className="card">
          {!list.length && <p className="text-sm text-[var(--ink-3)]">Tidak ada paket untuk filter ini.</p>}
          <ul className="divide-y divide-[var(--brand-line)] text-sm">
            {list.map((p) => (
              <li key={p.id} className="flex items-center gap-3 py-2">
                <form action={toggleFavorite.bind(null, slug, p.id, !p.favorite)}>
                  <button aria-label={p.favorite ? "Hapus dari favorit" : "Jadikan favorit"} className={`text-lg ${p.favorite ? "text-[var(--brand)]" : "text-[var(--ink-3)]"}`}>{p.favorite ? "★" : "☆"}</button>
                </form>
                <Link href={go("hasil", `&id=${p.id}`)} className="min-w-0 flex-1 hover:text-[var(--brand)]"><b>{p.title ?? "Paket baru"}</b><span className="block text-xs text-[var(--ink-3)]">{meta(p)}{p.parent_id ? " · variasi" : ""}</span></Link>
                <Badge status={p.status} />
              </li>
            ))}
          </ul>
        </section>
      </>
    );
  }

  // ---------------------------------------------------------------- angle & persona
  if (screen === "angle" || screen === "persona") {
    const kind = screen;
    const rows = masters.filter((m) => m.kind === kind);
    const used = (m: MasterVM) => packages.filter((p) => (kind === "angle" ? p.angle_key : p.persona_key) === m.key).length;
    return (
      <>
        {header}{nav}
        <section className="card">
          <ul className="divide-y divide-[var(--brand-line)] text-sm">
            {rows.map((m) => (
              <li key={m.key} className="flex flex-wrap items-start gap-3 py-2">
                <div className={`min-w-0 flex-1 ${m.active ? "" : "text-[var(--ink-3)] line-through"}`}>
                  <b>{m.label}</b>
                  {m.source === "ai_discovered" && <span className="ml-2 rounded-full bg-blue-50 px-2 py-0.5 text-xs text-blue-800">Temuan AI</span>}
                  {!!m.data.needs_check && <span className="ml-2 rounded-full bg-amber-50 px-2 py-0.5 text-xs text-amber-900">Perlu dicek</span>}
                  <span className="block text-xs text-[var(--ink-3)]">
                    {kind === "angle"
                      ? [m.data.category, typeof m.data.funnel === "string" ? m.data.funnel.toUpperCase() : "", m.data.trigger ? `pemicu: ${m.data.trigger}` : "", m.data.hook ? `hook: ${m.data.hook}` : ""].filter(Boolean).join(" · ")
                      : [m.data.pain ? `masalah: ${m.data.pain}` : "", m.data.want ? `ingin: ${m.data.want}` : ""].filter(Boolean).join(" · ")}
                  </span>
                  <span className="block text-xs text-[var(--ink-3)]">Dipakai di {used(m)} paket</span>
                </div>
                {editor && m.tenant && m.id && (
                  <form action={toggleMaster.bind(null, slug, m.id, !m.active)}><button className="btn-ghost !py-1 text-xs">{m.active ? "Nonaktifkan" : "Aktifkan"}</button></form>
                )}
              </li>
            ))}
          </ul>
        </section>
        {editor ? (
          <section className="card space-y-3">
            <h2 className="section-title">Tambah {kind}</h2>
            <ActionForm action={addMaster.bind(null, slug, kind)} submit="Tambah" className="grid gap-3 sm:grid-cols-2">
              <label className="label">Nama<input name="label" required maxLength={120} className="input" /></label>
              {kind === "angle" ? (
                <>
                  <label className="label">Kategori<input name="category" maxLength={60} className="input" placeholder="Emosional, Bukti sosial, Momen musiman" /></label>
                  <label className="label">Tahap funnel<select name="funnel" className="input" defaultValue="tofu"><option value="tofu">TOFU</option><option value="mofu">MOFU</option><option value="bofu">BOFU</option></select></label>
                  <label className="label">Pemicu emosi<input name="trigger" maxLength={60} className="input" /></label>
                  <label className="label sm:col-span-2">Contoh hook<input name="hook" maxLength={160} className="input" /></label>
                </>
              ) : (
                <>
                  <label className="label">Masalah yang dirasakan<input name="pain" maxLength={200} className="input" /></label>
                  <label className="label">Yang diinginkan<input name="want" maxLength={200} className="input" /></label>
                </>
              )}
            </ActionForm>
          </section>
        ) : <p className="text-sm text-[var(--ink-3)]">Hanya pemilik atau admin yang bisa menambah atau menonaktifkan {kind}.</p>}
      </>
    );
  }

  // ---------------------------------------------------------------- performa (manual)
  const live = packages.filter((p) => ["tayang", "produksi", "disetujui"].includes(p.status));
  const n = (p: Pkg, k: string) => Number((p.performance ?? {})[k] ?? 0);
  return (
    <>
      {header}{nav}
      <section className="card space-y-2">
        <h2 className="section-title">Sumber angka</h2>
        <ul className="grid gap-2 text-sm sm:grid-cols-3">
          {["Instagram Insights", "TikTok", "Meta Ads"].map((s) => (
            <li key={s} className="flex items-center justify-between rounded-xl border border-[var(--brand-line)] bg-white p-3"><span>{s}</span><span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">Belum terhubung</span></li>
          ))}
        </ul>
        <p className="text-xs text-[var(--ink-3)]">Sampai terhubung, isi angka per paket secara manual di bawah. Arif memakainya saat mencari ide berikutnya.</p>
      </section>
      <section className="card overflow-x-auto">
        {!live.length && <p className="text-sm text-[var(--ink-3)]">Belum ada paket berstatus disetujui, produksi, atau tayang.</p>}
        {!!live.length && (
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-[var(--ink-3)]"><th className="py-1">Paket</th><th>Angle</th><th>Views</th><th>Suka</th><th>Komentar</th><th>Bagikan</th><th>Simpan</th></tr></thead>
            <tbody className="divide-y divide-[var(--brand-line)]">
              {live.map((p) => (
                <tr key={p.id}><td className="py-1.5"><Link href={go("hasil", `&id=${p.id}`)} className="hover:text-[var(--brand)]">{p.title}</Link></td><td>{label("angle", p.angle_key)}</td>
                  {["views", "likes", "comments", "shares", "saves"].map((k) => <td key={k}>{n(p, k).toLocaleString("id-ID")}</td>)}</tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      {live.map((p) => (
        <details key={p.id} className="card">
          <summary className="cursor-pointer text-sm font-semibold">Isi angka: {p.title}</summary>
          <ActionForm action={savePerformance.bind(null, slug, p.id)} className="mt-3 grid gap-3 sm:grid-cols-3">
            {[["views", "Views"], ["likes", "Suka"], ["comments", "Komentar"], ["shares", "Bagikan"], ["saves", "Simpan"], ["clicks", "Klik tautan"]].map(([k, l]) => (
              <label key={k} className="label">{l}<input name={k} inputMode="numeric" defaultValue={String((p.performance ?? {})[k] ?? "")} className="input" /></label>
            ))}
            <label className="label sm:col-span-3">Catatan<input name="perf_note" maxLength={300} defaultValue={String((p.performance ?? {}).note ?? "")} className="input" /></label>
          </ActionForm>
        </details>
      ))}
    </>
  );
}
