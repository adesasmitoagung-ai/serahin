import { z } from "zod";

/** Strict JSON contracts between agents. Each agent's output is validated before it touches the DB. */

export const Platform = z.enum(["tiktok", "instagram", "facebook", "youtube"]);
export const Format = z.enum(["video_avatar", "video_quote", "carousel", "image", "story"]);

export const BookTopics = z.object({
  topics: z.array(z.object({
    title: z.string().min(3),
    angle: z.string(),
    pillar: z.string(),
    audience_question: z.string().describe("pertanyaan nyata yang dicari audiens"),
    quote: z.string().describe("kutipan PERSIS dari potongan naskah, kosongkan jika tidak ada"),
    chunk_ref: z.number().int().describe("nomor potongan [n] sumber"),
    hook_ideas: z.array(z.string()).min(1).max(5),
  })).min(1).max(12),
});

export const ViralPatterns = z.object({
  patterns: z.array(z.object({
    title: z.string(),
    hook_formula: z.string(),
    structure: z.array(z.string()).min(2),
    duration_s: z.number().int().min(5).max(180),
    why_it_works: z.string(),
    adapt_for_tenant: z.string(),
  })).min(1).max(10),
});

export const ConversationInsights = z.object({
  insights: z.array(z.object({
    title: z.string(),
    kind: z.enum(["question", "objection", "pain", "language"]),
    verbatim_example: z.string().describe("kalimat asli calon pembeli, TANPA nama/nomor"),
    content_idea: z.string(),
    frequency_hint: z.number().int().min(1).max(10),
  })).min(1).max(20),
});

export const DayPlan = z.object({
  items: z.array(z.object({
    slot_index: z.number().int().describe("indeks slot [n] yang diisi; setiap slot tepat satu item"),
    signal_index: z.number().int().describe("indeks sinyal [n] yang dipakai"),
    pillar: z.string(),
    hook: z.string(),
    angle: z.string(),
  })).min(1),
});

export const Script = z.object({
  hook: z.string().max(160),
  spoken_script: z.string().describe("naskah yang diucapkan AI Twin, 90–130 kata untuk video"),
  on_screen_text: z.array(z.string()).max(8),
  slides: z.array(z.string()).max(10).describe("isi per slide untuk carousel/story; kosong untuk video"),
  visual_brief: z.string(),
  captions: z.object({
    tiktok: z.string(),
    instagram: z.string(),
    facebook: z.string(),
    youtube_title: z.string().max(100),
    youtube_description: z.string(),
  }),
  hashtags: z.array(z.string()).max(8),
  cta: z.string(),
  quotes_used: z.array(z.string()).describe("setiap kutipan buku yang dipakai, persis"),
  image_prompts: z.array(z.string()).max(10).default([])
    .describe("hanya untuk image/carousel/story: satu prompt gambar per slide (bahasa Inggris), menyebut teks Indonesia yang tampil persis dalam tanda kutip; kosong untuk video"),
});

export const QcVerdict = z.object({
  pass: z.boolean(),
  issues: z.array(z.object({
    severity: z.enum(["block", "warn"]),
    rule: z.string(),
    detail: z.string(),
  })),
  suggested_fix: z.string().optional(),
});

/** Lead qualification from a chat: where the prospect is and what to send next. */
export const LeadVerdict = z.object({
  stage: z.enum(["cold", "warm", "hot", "customer"]).describe("cold = baru kenal/tanya umum; warm = tertarik, tanya detail; hot = siap beli (tanya harga final, cara bayar, stok, kirim); customer = sudah bayar/konfirmasi beli"),
  score: z.number().int().min(0).max(100).describe("peluang membeli 0–100"),
  reason: z.string().max(300).describe("1 kalimat alasan, kutip sinyal dari chat"),
  signals: z.array(z.string().max(120)).max(5).default([]),
  next_action: z.string().max(240).describe("langkah berikutnya untuk tim, konkret"),
  reply: z.string().max(1200).describe("draf balasan WhatsApp siap kirim, hangat, gaya chat; kosong jika tidak perlu dibalas").default(""),
});

/** Ready-to-use deliverable for the client team: message templates, pitches, session plans. */
export const MessageKit = z.object({
  summary: z.string().max(400).describe("1–2 kalimat: apa isi kit ini dan cara memakainya"),
  sections: z.array(z.object({
    title: z.string().max(80),
    purpose: z.string().max(200),
    items: z.array(z.object({
      label: z.string().max(100),
      when: z.string().max(100).default("").describe("kapan dipakai / dikirim; kosongkan jika tidak relevan"),
      text: z.string().min(10).max(1500).describe("teks siap salin; pakai {nama} untuk nama penerima"),
    })).min(1).max(10),
  })).min(1).max(8),
  // Optional in practice: models sometimes omit it when nothing is missing.
  needs: z.array(z.string().max(160)).max(6).default([]).describe("data yang masih kurang dari tim klien agar kit lebih tajam"),
});

export type TBookTopics = z.infer<typeof BookTopics>;
export type TViralPatterns = z.infer<typeof ViralPatterns>;
export type TConversationInsights = z.infer<typeof ConversationInsights>;
export type TDayPlan = z.infer<typeof DayPlan>;
export type TScript = z.infer<typeof Script>;
export type TMessageKit = z.infer<typeof MessageKit>;
export type TQcVerdict = z.infer<typeof QcVerdict>;
