/**
 * Tahap funnel bawaan menurut jarak ke tanggal launch (zona Asia/Jakarta):
 * lebih dari 6 hari sebelum launch = TOFU, 1–6 hari sebelum = MOFU, hari launch dan sesudahnya = BOFU.
 * Untuk launch 27 Des: TOFU sampai 20 Des, MOFU 21–26 Des, BOFU 27 Des dan sesudahnya. Tanpa tanggal launch = TOFU.
 */
export type Funnel = "tofu" | "mofu" | "bofu";

const jakartaDay = (d: Date) => new Date(d.getTime() + 7 * 3600_000).toISOString().slice(0, 10);

export function daysToLaunch(launchDate: string | null | undefined, now: Date): number | null {
  if (!launchDate || !/^\d{4}-\d{2}-\d{2}/.test(launchDate)) return null;
  const today = Date.parse(`${jakartaDay(now)}T00:00:00Z`);
  const launch = Date.parse(`${launchDate.slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(launch) ? null : Math.round((launch - today) / 86_400_000);
}

export function funnelFor(launchDate: string | null | undefined, now: Date): Funnel {
  const d = daysToLaunch(launchDate, now);
  if (d === null) return "tofu";
  if (d <= 0) return "bofu";
  return d <= 6 ? "mofu" : "tofu";
}
