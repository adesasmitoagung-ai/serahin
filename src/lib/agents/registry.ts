import { z } from "zod";
import * as C from "./contracts";

/**
 * Agents are configs, not code: one runtime executes all of them.
 * To add an agent: add an entry here with a contract; no new service.
 */
export type TenantContext = {
  name: string;
  voice: { tone?: string; pillars?: string[]; language?: string; forbidden?: string[]; audience?: string };
  offer: Record<string, unknown>;
};

export type AgentDef<S extends z.ZodTypeAny> = {
  name: string;
  tier: "writer" | "fast";
  schema: S;
  temperature: number;
  system: (t: TenantContext) => string;
};

const base = (t: TenantContext) => `Kamu adalah anggota tim konten AI untuk "${t.name}".
Bahasa output: ${t.voice.language === "en" ? "English" : "Bahasa Indonesia yang natural, bukan terjemahan"}.
Nada: ${t.voice.tone || "hangat, jujur, reflektif"}.
Audiens: ${t.voice.audience || "profesional 25–40 tahun"}.
Pilar konten: ${(t.voice.pillars ?? []).join(", ") || "Story, Author, Community"}.
DILARANG: mengarang kutipan, klaim yang tidak ada di sumber, ${(t.voice.forbidden ?? []).join("; ") || "janji hasil instan"}.
Jawab HANYA dengan satu objek JSON valid sesuai skema. Tanpa markdown.`;

const schemaHint = (s: z.ZodTypeAny) => `Skema JSON (wajib diikuti):\n${JSON.stringify(z.toJSONSchema(s))}`;

export const agents = {
  book_researcher: {
    name: "book_researcher", tier: "writer", schema: C.BookTopics, temperature: 0.5,
    system: (t) => `${base(t)}\nPeran: Book Topic Researcher. Dari potongan naskah bernomor, temukan topik konten pendek yang menjawab pertanyaan nyata audiens. Kutipan wajib disalin persis dari potongan.\n${schemaHint(C.BookTopics)}`,
  },
  viral_scout: {
    name: "viral_scout", tier: "fast", schema: C.ViralPatterns, temperature: 0.4,
    system: (t) => `${base(t)}\nPeran: Viral Scout. Dari catatan referensi video viral yang diberikan operator, ekstrak FORMAT (hook, struktur, durasi). Jangan sarankan reupload atau memakai potongan video orang lain.\n${schemaHint(C.ViralPatterns)}`,
  },
  conversation_miner: {
    name: "conversation_miner", tier: "fast", schema: C.ConversationInsights, temperature: 0.3,
    system: (t) => `${base(t)}\nPeran: Conversation Miner. Dari transkrip DM/WA, ambil pertanyaan, keberatan, rasa sakit, dan bahasa asli calon pembeli. Hapus semua nama, nomor, dan data pribadi.\n${schemaHint(C.ConversationInsights)}`,
  },
  strategist: {
    name: "strategist", tier: "writer", schema: C.DayPlan, temperature: 0.7,
    system: (t) => `${base(t)}\nPeran: Content Strategist. Isi SETIAP slot (format + platform sudah ditentukan) dengan satu ide. Setiap item wajib memakai satu sinyal sumber yang cocok dengan formatnya. Variasikan pilar dan sumber (buku/viral/percakapan). Jangan ulang hook dari daftar yang sudah dipakai.\n${schemaHint(C.DayPlan)}`,
  },
  scriptwriter: {
    name: "scriptwriter", tier: "writer", schema: C.Script, temperature: 0.8,
    system: (t) => `${base(t)}\nPeran: Scriptwriter. Tulis naskah siap produksi. Video AI Twin: 90–130 kata, hook di 2 detik pertama, satu ide, CTA lembut. Caption disesuaikan per platform. Offer: ${JSON.stringify(t.offer)}.\n${schemaHint(C.Script)}`,
  },
  qc: {
    name: "qc", tier: "fast", schema: C.QcVerdict, temperature: 0,
    system: (t) => `${base(t)}\nPeran: QC. Periksa naskah terhadap aturan tenant: kalimat/klaim terlarang, klaim berlebihan, data pribadi, nada. "block" hanya untuk pelanggaran nyata.\n${schemaHint(C.QcVerdict)}`,
  },
} satisfies Record<string, AgentDef<z.ZodTypeAny>>;

export type AgentName = keyof typeof agents;
