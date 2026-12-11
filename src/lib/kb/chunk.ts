/**
 * Split text into ~1,200-char chunks on paragraph boundaries with a small overlap.
 * Tracks the latest chapter heading ("Bab 3", "Chapter 3") and page marker as source_ref.
 */
export function chunkText(text: string, size = 1200, overlap = 150): { content: string; source_ref: string | null }[] {
  const paras = text.replace(/\r/g, "").split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const out: { content: string; source_ref: string | null }[] = [];
  let buf = "";
  let chapter: string | null = null;
  let page: string | null = null;
  const ref = () => [chapter, page].filter(Boolean).join(", ") || null;
  for (const p of paras) {
    const pm = p.match(/^\[\[hal (\d+)\]\]/);
    if (pm) page = `hal ${pm[1]}`;
    const body = p.replace(/^\[\[hal \d+\]\]\s*/, "");
    const cm = body.match(/^(bab|chapter|bagian)\s+[\w\d]+[^\n]{0,60}/i);
    if (cm) chapter = cm[0].trim();
    if (!body) continue;
    if (buf && buf.length + body.length > size) {
      out.push({ content: buf, source_ref: ref() });
      buf = buf.slice(-overlap) + "\n\n" + body;
    } else {
      buf = buf ? `${buf}\n\n${body}` : body;
    }
    while (buf.length > size * 1.5) {
      out.push({ content: buf.slice(0, size), source_ref: ref() });
      buf = buf.slice(size - overlap);
    }
  }
  if (buf.trim()) out.push({ content: buf, source_ref: ref() });
  return out;
}

/** Normalize for verbatim quote checks: case, whitespace and curly quotes. */
export function normalizeForQuote(s: string): string {
  return s.toLowerCase().replace(/[“”"]/g, '"').replace(/[‘’']/g, "'").replace(/\s+/g, " ").trim();
}
