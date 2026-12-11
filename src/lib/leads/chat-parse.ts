/**
 * Parse a pasted chat or a WhatsApp "Export chat" .txt into messages.
 * Handles Android ("12/12/26 10.15 - Nama: teks") and iOS ("[12/12/26, 10.15.33] Nama: teks"),
 * with "/", "." or "-" dates, 2- or 4-digit years, ":" or "." times and optional AM/PM.
 * Anything that does not look like an export becomes one inbound message.
 */
export type ParsedMessage = { sender: string | null; body: string; sentAt: string | null; direction: "in" | "out" };

const LINE = /^\[?(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4}),?\s+(\d{1,2})[.:](\d{2})(?:[.:](\d{2}))?\s*([AaPp][Mm])?\]?\s*(?:-\s*)?([^:]{1,60}):\s?(.*)$/;
const SYSTEM = /(end-to-end|dienkripsi|encrypted|<media omitted>|<media tidak disertakan>|pesan ini telah dihapus|this message was deleted)/i;

function toIso(d: string, m: string, y: string, h: string, min: string, ap?: string) {
  let year = Number(y); if (year < 100) year += 2000;
  let hour = Number(h);
  if (ap) { const pm = /p/i.test(ap); if (pm && hour < 12) hour += 12; if (!pm && hour === 12) hour = 0; }
  const day = Number(d), mon = Number(m);
  if (mon < 1 || mon > 12 || day < 1 || day > 31) return null;
  // WhatsApp exports use the phone's local time; Indonesian clients are on WIB.
  const iso = `${year}-${String(mon).padStart(2, "0")}-${String(day).padStart(2, "0")}T${String(hour).padStart(2, "0")}:${min}:00+07:00`;
  return Number.isNaN(Date.parse(iso)) ? null : new Date(iso).toISOString();
}

export function parseChat(raw: string, prospectName: string): ParsedMessage[] {
  const text = raw.replace(/\r/g, "").replace(/[‎‏‪-‮]/g, "").trim();
  if (!text) return [];
  const out: { sender: string; body: string; sentAt: string | null }[] = [];
  for (const line of text.split("\n")) {
    const m = line.match(LINE);
    if (m) {
      out.push({ sender: m[8].trim(), body: m[9], sentAt: toIso(m[1], m[2], m[3], m[4], m[5], m[7]) });
    } else if (out.length) {
      out[out.length - 1].body += `\n${line}`;
    }
  }
  const msgs = out.filter((o) => o.body.trim() && !SYSTEM.test(o.body));
  if (!msgs.length) return [{ sender: null, body: text.slice(0, 4000), sentAt: null, direction: "in" }];

  // Who is the prospect? The sender whose name matches; else, if exactly two people talk, the one who spoke first.
  const p = prospectName.trim().toLowerCase();
  const senders = [...new Set(msgs.map((x) => x.sender))];
  const match = senders.find((s) => p && (s.toLowerCase().includes(p) || p.includes(s.toLowerCase())))
    ?? senders.find((s) => /^\+?[\d\s-]{8,}$/.test(s))
    ?? (senders.length === 2 ? msgs[0].sender : null);
  return msgs.slice(-200).map((x) => ({
    sender: x.sender, body: x.body.trim().slice(0, 4000), sentAt: x.sentAt,
    direction: !match || x.sender === match ? "in" : "out",
  }));
}

/** The prospect's display name from an export, when the team did not type one. */
export function guessProspect(msgs: ParsedMessage[]) {
  return msgs.find((m) => m.direction === "in" && m.sender)?.sender ?? null;
}
