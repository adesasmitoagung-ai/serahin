import { daysToLaunch, funnelFor, type Funnel } from "./funnel";

/** Satu baris content_masters yang sudah digabung (baris tenant menimpa templat platform). */
export type MasterVM = { id: string | null; kind: string; key: string; label: string; data: Record<string, unknown>; source: string; tenant: boolean; active: boolean };
export type Selection = { objective: string; funnel: string; angle: string; persona: string; format: string; hook_type: string; platform: string; duration: string };
export type StepRec = { sel: Partial<Selection>; reason: string };

const FUNNEL_LABEL: Record<Funnel, string> = { tofu: "TOFU (kenal)", mofu: "MOFU (pertimbangan)", bofu: "BOFU (keputusan)" };

/**
 * Saran pilihan di tiap langkah generator. Tanpa AI dan tanpa biaya: dihitung dari tanggal launch dan data master
 * (funnel tiap tujuan/angle, persona yang terkait angle). Teks alasannya menyebut dasar saran itu.
 */
export function recommend(masters: MasterVM[], launchDate: string | null, now: Date): { steps: StepRec[]; all: Selection; days: number | null; funnel: Funnel } {
  const of = (k: string) => masters.filter((m) => m.kind === k && m.active);
  const funnel = funnelFor(launchDate, now);
  const days = daysToLaunch(launchDate, now);
  const objective = of("objective").find((m) => m.data.funnel === funnel) ?? of("objective")[0];
  const angle = of("angle").find((m) => m.data.funnel === funnel && !m.data.needs_check) ?? of("angle")[0];
  const linked = Array.isArray(angle?.data.personas) ? (angle!.data.personas as string[]) : [];
  const persona = of("persona").find((m) => linked.includes(m.key)) ?? of("persona")[0];
  const format = of("format").find((m) => m.key === "talking-head") ?? of("format")[0];
  const platform = of("platform").find((m) => m.key === "reels") ?? of("platform")[0];
  const when = days === null ? "Tanggal launch belum diisi, jadi saya mulai dari tahap kenal." :
    days > 0 ? `Masih ${days} hari sebelum launch, jadi tahap yang cocok ${FUNNEL_LABEL[funnel]}.` :
    days === 0 ? "Hari ini hari launch, jadi tahap yang cocok BOFU (keputusan)." : `Launch sudah lewat ${-days} hari, jadi tahap yang cocok BOFU (keputusan).`;
  const steps: StepRec[] = [
    { sel: { objective: objective?.key ?? "" }, reason: objective ? `${when} Tujuan yang sejalan: ${objective.label}.` : when },
    { sel: { funnel, angle: angle?.key ?? "" }, reason: angle ? `Angle ${angle.label} ditandai untuk tahap ${FUNNEL_LABEL[funnel]}.` : `Belum ada angle untuk tahap ${FUNNEL_LABEL[funnel]}.` },
    { sel: { persona: persona?.key ?? "" }, reason: persona ? (linked.includes(persona.key) ? `${persona.label} terkait langsung dengan angle ${angle?.label}.` : `Belum ada persona yang terkait angle ini, jadi saya pakai ${persona.label}.`) : "Belum ada persona." },
    { sel: { format: format?.key ?? "", hook_type: "" }, reason: format ? `${format.label} paling sederhana diproduksi. Tipe hook saya serahkan ke AI supaya keluar beberapa jenis.` : "" },
    { sel: { platform: platform?.key ?? "", duration: "30" }, reason: "Durasi 30 detik cukup untuk hook, dua poin, dan ajakan." },
  ];
  const all = Object.assign({ objective: "", funnel, angle: "", persona: "", format: "", hook_type: "", platform: "", duration: "30" }, ...steps.map((s) => s.sel)) as Selection;
  return { steps, all, days, funnel };
}
