const PLAT: Record<string, string> = { tiktok: "TT", instagram: "IG", facebook: "FB", youtube: "YT" };

export function attributionCode(prefix: string, platform: string, seq: number) {
  return `${prefix}-${PLAT[platform] ?? "XX"}-${String(seq).padStart(3, "0")}`;
}

export function utmUrl(buyUrl: string | undefined, platform: string, campaign: string, code: string) {
  if (!buyUrl) return null;
  try {
    const u = new URL(buyUrl);
    u.searchParams.set("utm_source", platform);
    u.searchParams.set("utm_medium", "social");
    u.searchParams.set("utm_campaign", campaign);
    u.searchParams.set("utm_content", code);
    return u.toString();
  } catch {
    return null;
  }
}

export function waLink(waNumber: string | undefined, code: string, opener = "Halo, saya mau tanya") {
  if (!waNumber) return null;
  const n = waNumber.replace(/\D/g, "").replace(/^0/, "62");
  return `https://wa.me/${n}?text=${encodeURIComponent(`${opener} (${code})`)}`;
}

/** Convert a local date + "HH:MM" in an IANA timezone to a UTC Date. */
export function zonedToUtc(date: string, hhmm: string, timeZone: string): Date {
  const guess = new Date(`${date}T${hhmm}:00Z`);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone, hour12: false, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
  }).formatToParts(guess);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asLocal = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour") % 24, get("minute"));
  return new Date(guess.getTime() - (asLocal - guess.getTime()));
}
