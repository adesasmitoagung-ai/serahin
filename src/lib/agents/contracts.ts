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

/** Studio Video: 3 angle dari Arif, masing-masing berakar pada potongan KB tenant. */
export const StudioAngles = z.object({
  angles: z.array(z.object({
    title: z.string().min(3).max(120),
    hook: z.string().min(3).max(160).describe("kalimat pembuka 2 detik pertama"),
    why: z.string().max(400).describe("kenapa angle ini cocok dengan tujuan dan audiens"),
    chunk_refs: z.array(z.number().int()).min(1).max(5).describe("nomor potongan [n] yang menjadi dasar"),
  })).min(1).max(3),
});

/** Studio Video: naskah per scene dari Sekar. Fakta hanya dari potongan KB bernomor. */
export const Scenes = z.object({
  hook: z.string().max(160),
  scenes: z.array(z.object({
    seconds: z.number().int().min(2).max(15),
    visual: z.string().max(500).describe("gambaran visual scene (Indonesia), tanpa teks palsu, tanpa wajah orang nyata"),
    image_prompt: z.string().max(600).describe("prompt gambar bahasa Inggris untuk scene ini, vertikal 9:16"),
    voiceover: z.string().max(400).describe("kalimat yang diucapkan narator"),
    on_screen_text: z.string().max(120).default(""),
    chunk_refs: z.array(z.number().int()).max(5).default([]).describe("nomor potongan [n] sumber fakta di scene ini"),
  })).min(2).max(10),
  captions: z.object({
    tiktok: z.string(), instagram: z.string(), facebook: z.string(),
    youtube_title: z.string().max(100), youtube_description: z.string(),
  }),
  hashtags: z.array(z.string()).max(8),
  cta: z.string(),
  claims_used: z.array(z.string()).max(10).default([]).describe("setiap klaim produk yang dipakai, persis seperti di naskah"),
});

export type TBookTopics = z.infer<typeof BookTopics>;
export type TViralPatterns = z.infer<typeof ViralPatterns>;
export type TConversationInsights = z.infer<typeof ConversationInsights>;
export type TDayPlan = z.infer<typeof DayPlan>;
export type TScript = z.infer<typeof Script>;
export type TMessageKit = z.infer<typeof MessageKit>;
export type TQcVerdict = z.infer<typeof QcVerdict>;
/** Content Intelligence (paket konten). Fakta, kutipan, dan testimoni hanya dari potongan dokumen bernomor. */
const Refs = z.array(z.number().int()).max(5).default([]).describe("nomor potongan [n] sumber fakta");
export const ContentStrategy = z.object({
  title: z.string().min(3).max(120).describe("judul kerja paket, singkat"),
  summary: z.object({
    goal: z.string().max(300).describe("apa yang ingin dicapai video ini"),
    audience_insight: z.string().max(400).describe("apa yang dirasakan persona, dari data persona yang diberikan"),
    key_message: z.string().max(300),
    why_now: z.string().max(300).describe("kenapa relevan sekarang (tahap funnel, momen, jarak ke tanggal penting)"),
  }),
  concepts: z.array(z.object({
    name: z.string().min(3).max(100),
    idea: z.string().max(500),
    why: z.string().max(300),
    chunk_refs: Refs,
  })).min(3).max(3),
  recommended: z.number().int().min(0).max(2).describe("index konsep yang paling disarankan"),
  hooks: z.array(z.object({
    text: z.string().min(3).max(160),
    type: z.string().max(40).describe("key tipe hook dari daftar"),
    reason: z.string().max(240).describe("alasan hook ini cocok; jangan mengklaim pasti viral"),
  })).min(5).max(8),
  needs: z.array(z.string().max(200)).max(6).default([]).describe("data yang belum ada di sumber dan perlu diisi klien"),
});

export const ContentScript = z.object({
  script: z.object({
    hook: z.string().max(200),
    body: z.array(z.string().max(400)).min(1).max(8),
    cta: z.string().max(200),
  }),
  scenes: z.array(z.object({
    seconds: z.number().int().min(2).max(15),
    visual: z.string().max(400),
    camera: z.string().max(160).describe("sudut dan gerak kamera"),
    voiceover: z.string().max(400),
    on_screen_text: z.string().max(120).default(""),
    sound: z.string().max(120).default(""),
    transition: z.string().max(80).default(""),
    image_prompt: z.string().max(600).describe("prompt gambar/video AI bahasa Inggris, vertikal 9:16, tanpa teks terbaca, tanpa wajah orang nyata"),
    chunk_refs: Refs,
  })).min(2).max(10),
  voiceover: z.object({
    tone: z.string().max(120),
    pace: z.string().max(80),
    full_text: z.string().max(2000),
  }),
  social: z.object({
    caption_instagram: z.string().max(2200),
    caption_tiktok: z.string().max(2200),
    youtube_title: z.string().max(100),
    youtube_description: z.string().max(1000),
    hashtags: z.array(z.string().max(40)).max(10),
    comment_prompt: z.string().max(200).describe("pertanyaan untuk memancing komentar"),
  }),
});

export const ContentDiscovery = z.object({
  ideas: z.array(z.object({
    title: z.string().min(3).max(120),
    objective: z.string().max(40).describe("key tujuan dari daftar"),
    funnel: z.enum(["tofu", "mofu", "bofu"]),
    angle: z.string().max(40).describe("key angle dari daftar, atau key angle baru di new_angle"),
    new_angle: z.object({
      key: z.string().regex(/^[a-z0-9][a-z0-9-]{0,40}$/),
      label: z.string().max(100),
      category: z.string().max(60),
      trigger: z.string().max(60),
    }).nullable().default(null),
    persona: z.string().max(40).describe("key persona dari daftar"),
    format: z.string().max(40).describe("key format dari daftar"),
    hook: z.string().max(160),
    why: z.string().max(400).describe("alasan berbasis data yang diberikan, tanpa klaim pasti viral"),
    chunk_refs: Refs,
  })).min(3).max(5),
});

export type TStudioAngles = z.infer<typeof StudioAngles>;
export type TScenes = z.infer<typeof Scenes>;
export type TContentStrategy = z.infer<typeof ContentStrategy>;
export type TContentScript = z.infer<typeof ContentScript>;
export type TContentDiscovery = z.infer<typeof ContentDiscovery>;
