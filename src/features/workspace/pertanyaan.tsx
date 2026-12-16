import Link from "next/link";
import { Check, ChevronRight } from "lucide-react";
import type { WorkspaceCtx } from "@/lib/workspace/context";
import { getPlaybook, intakeStats, fmtDate, daysUntil, type Question, type Answers } from "@/lib/playbooks";
import { memberById, TWIN } from "@/lib/team";
import { Avatar } from "@/components/office";
import { ActionForm } from "@/components/action-form";
import { saveAnswers } from "@/app/t/[slug]/launch-actions";

const who = (id: string) => (id === "twin" ? TWIN : memberById(id));

function Field({ q, value }: { q: Question; value: string }) {
  const v = value || q.suggest || "";
  switch (q.type) {
    case "textarea": return <textarea name={q.key} defaultValue={v} rows={3} placeholder={q.placeholder} className="input" />;
    case "lines": return <textarea name={q.key} defaultValue={v} rows={4} placeholder={q.placeholder ?? "Satu per baris"} className="input font-mono text-xs" />;
    case "date": return <input type="date" name={q.key} defaultValue={v} className="input md:max-w-56" />;
    case "number": return <input name={q.key} inputMode="numeric" defaultValue={v} placeholder={q.placeholder} className="input md:max-w-56" />;
    case "money": return (
      <div className="relative md:max-w-56"><span className="pointer-events-none absolute left-3 top-[13px] text-sm text-[var(--ink-3)]">Rp</span>
        <input name={q.key} inputMode="numeric" defaultValue={v} placeholder={q.placeholder} className="input pl-9" /></div>);
    case "phone": return <input name={q.key} type="tel" inputMode="tel" defaultValue={v} placeholder={q.placeholder} className="input md:max-w-64" />;
    case "choice": return (
      <div className="mt-2 flex flex-wrap gap-2">
        {q.options!.map((o) => (
          <label key={o} className="flex cursor-pointer items-center gap-2 rounded-full border border-[var(--brand-line)] bg-white px-3 py-1.5 text-sm has-[:checked]:border-[var(--brand)] has-[:checked]:bg-[var(--brand-soft)]">
            <input type="radio" name={q.key} value={o} defaultChecked={v === o} className="accent-[var(--brand)]" />{o}
          </label>))}
      </div>);
    case "multi": {
      const set = new Set(v.split(",").map((s) => s.trim()));
      return (
        <div className="mt-2 flex flex-wrap gap-2">
          {q.options!.map((o) => (
            <label key={o} className="flex cursor-pointer items-center gap-2 rounded-full border border-[var(--brand-line)] bg-white px-3 py-1.5 text-sm has-[:checked]:border-[var(--brand)] has-[:checked]:bg-[var(--brand-soft)]">
              <input type="checkbox" name={q.key} value={o} defaultChecked={set.has(o)} className="accent-[var(--brand)]" />{o}
            </label>))}
        </div>);
    }
    default: return <input name={q.key} defaultValue={v} placeholder={q.placeholder} className="input" />;
  }
}

function DueBadge({ due, done }: { due?: string; done: boolean }) {
  if (!due || done) return null;
  const d = daysUntil(due);
  const tone = d < 0 ? "bg-red-50 text-red-700" : d <= 1 ? "bg-amber-50 text-amber-800" : "bg-[var(--ground-2)] text-[var(--ink-2)]";
  return <span className={`rounded-full px-2 py-0.5 text-xs ${tone}`}>{d < 0 ? `Lewat ${-d} hari` : d === 0 ? "Hari ini" : `Sebelum ${fmtDate(due)}`}</span>;
}

export async function PertanyaanView({ ctx }: { ctx: WorkspaceCtx }) {
  const { slug, base } = ctx;
  const { supabase, tenant, branding } = ctx;
  const pb = getPlaybook();
  const { data } = await supabase.from("intake_answers").select("question_key, answer, updated_at").eq("tenant_id", tenant.id);
  const a: Answers = Object.fromEntries((data ?? []).map((r) => [r.question_key, r.answer]));
  const when: Record<string, string> = Object.fromEntries((data ?? []).map((r) => [r.question_key, r.updated_at]));
  const s = intakeStats(pb, a);
  const name = branding.display_name || tenant.name;
  const save = saveAnswers.bind(null, slug);
  const R = 34, C = 2 * Math.PI * R;
  const firstOpen = pb.groups.find((g) => pb.questions.some((q) => q.group === g.id && !a[q.key]?.trim()))?.id;

  return (
    <>
      <section className="card flex flex-col gap-5 md:flex-row md:items-center">
        <svg width="92" height="92" viewBox="0 0 80 80" className="shrink-0" role="img" aria-label={`${s.pct}% terjawab`}>
          <circle cx="40" cy="40" r={R} fill="none" stroke="var(--brand-soft)" strokeWidth="8" />
          <circle cx="40" cy="40" r={R} fill="none" stroke="var(--brand)" strokeWidth="8" strokeLinecap="round"
            strokeDasharray={C} strokeDashoffset={C * (1 - s.pct / 100)} transform="rotate(-90 40 40)" />
          <text x="40" y="45" textAnchor="middle" fontSize="16" fontWeight="700" fill="var(--ink)">{s.pct}%</text>
        </svg>
        <div className="min-w-0 flex-1">
          <div className="eyebrow">Pertanyaan dari tim AI</div>
          <h1 className="page-title">{name}, tim kami butuh beberapa jawaban</h1>
          <p className="page-lead">
            Jawaban Anda langsung dipakai tim AI di caption, halaman jualan, dan balasan WhatsApp. Tidak perlu sekaligus:
            mulai dari yang bertanda <b>Penting</b>, simpan per kelompok. Tim Anda juga bisa ikut mengisi lewat{" "}
            <Link href={`${base}/pengaturan#tim`} className="font-semibold text-[var(--brand)] underline">undangan di Pengaturan</Link>.
          </p>
          <div className="mt-3 flex flex-wrap gap-2 text-xs">
            <span className="chip">{s.done} dari {s.total} terjawab</span>
            <span className="badge">{s.criticalDone} dari {s.criticalTotal} pertanyaan penting</span>
          </div>
        </div>
      </section>

      {s.openCritical.length > 0 && (
        <section className="card">
          <h2 className="section-title">Jawab ini dulu</h2>
          <p className="text-sm text-[var(--ink-3)]">Pertanyaan penting yang paling ditunggu tim. Klik untuk langsung ke kolomnya.</p>
          <ul className="mt-3 divide-y divide-[var(--brand-line)]">
            {s.openCritical.slice(0, 5).map((q) => (
              <li key={q.key} className="flex flex-wrap items-center gap-3 py-2.5">
                <a href={`#q-${q.key}`} className="min-w-0 flex-1 text-sm font-semibold hover:text-[var(--brand)] hover:underline">{q.label}</a>
                <DueBadge due={q.due} done={false} />
                <span className="text-xs text-[var(--ink-3)]">Ditunggu {q.usedBy.map((id) => who(id)?.name).filter(Boolean).join(", ")}</span>
              </li>))}
          </ul>
        </section>
      )}

      <nav className="flex flex-wrap gap-2" aria-label="Kelompok pertanyaan">
        {pb.groups.map((g) => {
          const qs = pb.questions.filter((q) => q.group === g.id);
          const done = qs.filter((q) => a[q.key]?.trim()).length;
          return <a key={g.id} href={`#${g.id}`} className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors duration-150 ${done === qs.length ? "border-green-200 bg-green-50 text-green-800" : "border-[var(--brand-line)] bg-white hover:bg-[var(--brand-soft)]"}`}>{g.title} <span className="text-[var(--ink-3)]">{done}/{qs.length}</span></a>;
        })}
      </nav>

      {pb.groups.map((g) => {
        const qs = pb.questions.filter((q) => q.group === g.id);
        const done = qs.filter((q) => a[q.key]?.trim()).length;
        // Hanya kelompok pertama yang belum lengkap dibuka otomatis, supaya halaman tidak sepanjang 37 pertanyaan.
        const open = g.id === firstOpen || s.openCritical.some((q) => q.group === g.id && q.key === s.openCritical[0]?.key);
        return (
          <details key={g.id} id={g.id} open={open} className="card group scroll-mt-6">
            <summary className="flex cursor-pointer list-none flex-wrap items-start justify-between gap-2 [&::-webkit-details-marker]:hidden">
              <div className="min-w-0 flex-1">
                <h2 className="section-title flex items-center gap-2"><ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-[var(--brand)] transition-transform duration-150 group-open:rotate-90" />{g.title}</h2>
                <p className="ml-6 text-sm text-[var(--ink-3)]">{g.why}</p>
              </div>
              <span className={`badge ${done === qs.length ? "!bg-green-50 !text-green-800" : ""}`}>{done === qs.length ? "Lengkap" : `${done} dari ${qs.length}`}</span>
            </summary>
            <ActionForm action={save} submit={`Simpan ${g.title.toLowerCase()}`} className="mt-4 space-y-5">
              <input type="hidden" name="group" value={g.id} />
              {qs.map((q) => {
                const answered = !!a[q.key]?.trim();
                return (
                  <div key={q.key} className="rounded-xl border border-transparent p-1 has-[:focus]:border-[var(--brand-line)]">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`grid h-5 w-5 place-items-center rounded-full text-xs ${answered ? "bg-green-600 text-white" : "border border-[var(--brand-line)]"}`} aria-hidden>{answered ? <Check className="h-3 w-3" /> : null}</span>
                      <span id={`q-${q.key}`} className="scroll-mt-6 text-sm font-medium text-[var(--ink)]">{q.label}</span>
                      {q.critical && !answered && <span className="rounded-full bg-[var(--brand-soft)] px-2 py-0.5 text-xs text-[var(--brand-ink)]">Penting</span>}
                      <DueBadge due={q.due} done={answered} />
                    </div>
                    {q.help && <p className="ml-7 text-xs text-[var(--ink-3)]">{q.help}</p>}
                    <div className="ml-7" role="group" aria-labelledby={`q-${q.key}`}><Field q={q} value={a[q.key] ?? ""} /></div>
                    <div className="ml-7 mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-[var(--ink-3)]">
                      <span className="flex -space-x-2">{q.usedBy.map((id) => { const m = who(id); return m ? <Avatar key={id} color={m.color} size={20} /> : null; })}</span>
                      Dipakai {q.usedBy.map((id) => who(id)?.name).filter(Boolean).join(", ")}
                      {when[q.key] && answered && <span>, diperbarui {new Date(when[q.key]).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>}
                    </div>
                  </div>);
              })}
            </ActionForm>
          </details>);
      })}
    </>
  );
}
