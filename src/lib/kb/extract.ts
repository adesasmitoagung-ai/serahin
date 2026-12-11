import "server-only";

/** Extract plain text from an uploaded book/document (PDF, DOCX, TXT, MD). */
export async function extractText(file: File): Promise<string> {
  const name = file.name.toLowerCase();
  const buf = new Uint8Array(await file.arrayBuffer());
  if (name.endsWith(".pdf")) {
    const { extractText: pdf, getDocumentProxy } = await import("unpdf");
    const doc = await getDocumentProxy(buf);
    const { text } = await pdf(doc, { mergePages: false });
    return (text as string[]).map((p, i) => `[[hal ${i + 1}]]\n${p}`).join("\n\n");
  }
  if (name.endsWith(".docx")) {
    const mammoth = await import("mammoth");
    const { value } = await mammoth.extractRawText({ buffer: Buffer.from(buf) });
    return value;
  }
  if (name.endsWith(".txt") || name.endsWith(".md")) return new TextDecoder().decode(buf);
  throw new Error("Format belum didukung. Pakai PDF, DOCX, TXT, atau MD.");
}
