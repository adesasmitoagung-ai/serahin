import { BOOK_LAUNCH } from "./book-launch";
import type { Playbook, Question } from "./types";

export type { Playbook, Question, Step } from "./types";

/** One playbook today; later chosen per tenant (tenant_config) without touching pages. */
export function getPlaybook(): Playbook {
  return BOOK_LAUNCH;
}

export type Answers = Record<string, string>;

export function intakeStats(pb: Playbook, a: Answers) {
  const answered = (q: Question) => !!a[q.key]?.trim();
  const critical = pb.questions.filter((q) => q.critical);
  const open = pb.questions.filter((q) => !answered(q));
  const openCritical = critical.filter((q) => !answered(q))
    .sort((x, y) => (x.due ?? "9999").localeCompare(y.due ?? "9999"));
  return {
    total: pb.questions.length,
    done: pb.questions.length - open.length,
    criticalTotal: critical.length,
    criticalDone: critical.length - openCritical.length,
    openCritical,
    pct: Math.round(((pb.questions.length - open.length) / pb.questions.length) * 100),
  };
}

export const TZ = "Asia/Jakarta";
export const todayJkt = () => new Date().toLocaleDateString("en-CA", { timeZone: TZ });

/** Whole days from today (Jakarta) to an ISO date; negative when past. */
export function daysUntil(iso: string) {
  const t = Date.parse(todayJkt() + "T00:00:00Z");
  return Math.round((Date.parse(iso + "T00:00:00Z") - t) / 86_400_000);
}
export function addDays(iso: string, n: number) {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export const fmtDate = (iso: string, withDay = false) =>
  new Date(iso + "T00:00:00Z").toLocaleDateString("id-ID", { timeZone: "UTC", day: "numeric", month: "short", ...(withDay ? { weekday: "short" } : {}) });

export const rupiah = (v?: string) => {
  const n = Number(String(v ?? "").replace(/[^0-9]/g, ""));
  return n ? "Rp" + n.toLocaleString("id-ID") : "";
};

/** Normalise an Indonesian phone number to 62xxxxxxxx; null when invalid. */
export function normPhone(v: string): string | null {
  let p = v.replace(/[^0-9]/g, "");
  if (p.startsWith("0")) p = "62" + p.slice(1);
  return /^62[0-9]{8,13}$/.test(p) ? p : null;
}
