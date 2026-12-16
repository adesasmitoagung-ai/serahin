// Mock OpenAI-compatible gateway + HeyGen v3 for local end-to-end tests. No network, no cost.
import http from "node:http";

const json = (res, code, body) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(body)); };
const videos = new Map();
const files = new Map(); // Supabase Storage tiruan: path → { type, bytes }
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
let images = 0;
/** WAV 16-bit mono 24 kHz: nada pendek, durasi mengikuti panjang teks (±15 karakter per detik). */
function wav(text) {
  const rate = 24000, n = Math.round(rate * Math.min(6, Math.max(1, text.length / 15)));
  const b = Buffer.alloc(44 + n * 2);
  b.write("RIFF", 0); b.writeUInt32LE(36 + n * 2, 4); b.write("WAVE", 8); b.write("fmt ", 12);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(3000 * Math.sin((2 * Math.PI * 220 * i) / rate)), 44 + i * 2);
  return b;
}

function answer(system, user) {
  if (system.includes("Book Topic Researcher")) {
    const m = user.match(/\[0\][^\n]*\n([^\n]{30,})/);
    const quote = m ? m[1].split(/[.!?]/)[0].trim() : "";
    return { topics: [0, 1, 2].map((i) => ({ title: `Topik buku ${i}`, angle: "sudut", pillar: "Story", audience_question: "kenapa?", quote: i === 0 ? quote : "kutipan karangan yang tidak ada", chunk_ref: 0, hook_ideas: ["hook"] })) };
  }
  if (system.includes("Viral Scout")) return { patterns: [{ title: "POV pivot karier", hook_formula: "POV", structure: ["hook", "cerita", "cta"], duration_s: 30, why_it_works: "relatable", adapt_for_tenant: "cerita penulis" }] };
  if (system.includes("Conversation Miner")) return { insights: [{ title: "Takut mulai lagi", kind: "pain", verbatim_example: "saya takut gagal lagi", content_idea: "3 langkah", frequency_hint: 4 }] };
  if (system.includes("Content Strategist untuk video pendek")) {
    return { angles: [0, 1, 2].map((i) => ({ title: `Angle ${i}`, hook: `Hook studio ${i} serum`, why: "cocok", chunk_refs: [1] })) };
  }
  if (system.includes("Scriptwriter video per scene")) {
    const scene = (i, extra = "") => ({ seconds: 10, visual: `visual ${i}`, image_prompt: `prompt ${i}`, voiceover: `suara ${i}${extra}`, on_screen_text: i === 0 ? "Hasil dapat berbeda" : "", chunk_refs: [1] });
    // Revisi pertama sengaja memakai frasa yang diblok tenant, supaya putaran revisi QC teruji.
    const bad = !user.includes("REVISI");
    const n = Number((system + user).match(/TEPAT (\d+) scene/)?.[1] ?? 3);
    return { hook: "Hook final studio", scenes: Array.from({ length: n }, (_, i) => scene(i, i === 0 && bad ? " sembuh total" : "")), captions: { tiktok: "cap tt", instagram: "cap ig", facebook: "cap fb", youtube_title: "judul", youtube_description: "desk" }, hashtags: ["serum"], cta: "cek keranjang", claims_used: [] };
  }
  if (system.includes("Content Strategist")) {
    const slots = [...user.matchAll(/^\[(\d+)\] (video_avatar|video_quote|carousel|image|story)/gm)].map((m) => Number(m[1]));
    return { items: slots.map((s) => ({ slot_index: s, signal_index: s % 3, pillar: "Story", hook: `Hook unik ${s}`, angle: "sudut" })) };
  }
  if (system.includes("Scriptwriter")) {
    const words = Array.from({ length: 100 }, (_, i) => `kata${i}`).join(" ");
    return { hook: "Hook final", spoken_script: words, on_screen_text: ["teks"], slides: [], visual_brief: "talking head", captions: { tiktok: "cap tt", instagram: "cap ig", facebook: "cap fb", youtube_title: "judul", youtube_description: "desk" }, hashtags: ["fightforit"], cta: "beli", quotes_used: [] };
  }
  if (system.includes("Peran: QC")) return { pass: true, issues: [] };
  return {};
}

const igContainers = new Map(); // id → { polls, published }
let igSeq = 0;
function instagram(req, res, raw) {
  const u = new URL(req.url, "http://mock");
  const p = u.pathname.replace(/^\/ig\/(api|graph)/, "").replace(/^\/v\d+\.\d+/, "");
  const token = u.searchParams.get("access_token") ?? (req.headers.authorization ?? "").replace(/^Bearer /, "");
  if (p === "/oauth/access_token") {
    const f = new URLSearchParams(raw.toString());
    if (!f.get("code") || !f.get("client_secret")) return json(res, 400, { error_type: "OAuthException", code: 400, error_message: "missing code" });
    return json(res, 200, { data: [{ access_token: "IGshort_mock_token_0123456789", user_id: "17841400000000001", permissions: "instagram_business_basic,instagram_business_content_publish" }] });
  }
  if (p === "/access_token") return json(res, 200, { access_token: "IGlong_mock_token_0123456789abcdef", token_type: "bearer", expires_in: 5184000 });
  if (p === "/refresh_access_token") return json(res, 200, { access_token: "IGlong_refreshed_mock_token_0123456789", token_type: "bearer", expires_in: 5184000 });
  if (token === "IGexpired") return json(res, 400, { error: { message: "Error validating access token", type: "OAuthException", code: 190 } });
  if (p === "/me") return json(res, 200, { user_id: "17841400000000001", username: "serahin.mock", account_type: "BUSINESS" });
  let m = p.match(/^\/(\d+)\/content_publishing_limit$/);
  if (m) return json(res, 200, { data: [{ quota_usage: 1, config: { quota_total: 100 } }] });
  m = p.match(/^\/(\d+)\/media$/);
  if (m && req.method === "POST") { const id = `c_${++igSeq}`; igContainers.set(id, { polls: 0, published: false }); return json(res, 200, { id }); }
  m = p.match(/^\/(\d+)\/media_publish$/);
  if (m && req.method === "POST") {
    const id = JSON.parse(raw.toString() || "{}").creation_id; const c = igContainers.get(id);
    if (!c) return json(res, 400, { error: { message: "container not found", code: 100 } });
    c.published = true; return json(res, 200, { id: `m_${id}` });
  }
  m = p.match(/^\/(c_\d+)$/);
  if (m) { const c = igContainers.get(m[1]); if (!c) return json(res, 404, { error: { message: "nf", code: 100 } }); c.polls++; return json(res, 200, { status_code: c.published ? "PUBLISHED" : c.polls > 1 ? "FINISHED" : "IN_PROGRESS", id: m[1] }); }
  m = p.match(/^\/(m_c_\d+)$/);
  if (m) return json(res, 200, { id: m[1], permalink: `https://www.instagram.com/p/${m[1]}/` });
  return json(res, 404, { error: { message: `mock: ${p}`, code: 100 } });
}

http.createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks);
  const sg = req.url.match(/^\/storage\/v1\/object\/sign\/tenant-files\/(.+)$/);
  if (sg && req.method === "POST") return json(res, 200, { signedURL: `/object/tenant-files/${sg[1]}?token=mock` });
  const st = req.url.match(/^\/storage\/v1\/object\/tenant-files\/([^?]+)/);
  if (st) {
    if (req.method === "POST") { files.set(st[1], { type: req.headers["content-type"], bytes: raw }); return json(res, 200, { Key: st[1] }); }
    const f = files.get(st[1]);
    if (!f) return json(res, 404, { error: "not found" });
    res.writeHead(200, { "content-type": f.type }); return res.end(f.bytes);
  }
  // Instagram API with Instagram Login tiruan (INSTAGRAM_API_BASE=http://127.0.0.1:4010/ig/api, INSTAGRAM_GRAPH_BASE=http://127.0.0.1:4010/ig/graph).
  if (req.url.startsWith("/ig/")) return instagram(req, res, raw);
  if (req.url.startsWith("/png/")) { res.writeHead(200, { "content-type": "image/png" }); return res.end(PNG); }
  const b = raw.length ? JSON.parse(raw.toString()) : {};
  if (req.url === "/v1/images/generations") return json(res, 200, { data: [{ task_id: `img_${++images}` }] });
  const tk = req.url.match(/^\/v1\/tasks\/(img_\d+)$/);
  if (tk) return json(res, 200, { data: { status: "completed", result: { images: [{ url: [`http://127.0.0.1:4010/png/${tk[1]}.png`] }] } } });
  if (/^\/v1beta\/models\/[^/]+:generateContent$/.test(req.url)) { // Gemini TTS: PCM mentah tanpa header WAV
    const pcm = wav(b.contents[0].parts[0].text).subarray(44);
    return json(res, 200, { candidates: [{ content: { parts: [{ inlineData: { mimeType: "audio/L16;codec=pcm;rate=24000", data: pcm.toString("base64") } }] } }] });
  }
  if (req.url.startsWith("/v1/text:synthesize")) return json(res, 200, { audioContent: wav(b.input.text).toString("base64") });
  if (req.url === "/v1/chat/completions") {
    const sys = b.messages[0].content, user = b.messages[1].content;
    return json(res, 200, { choices: [{ message: { content: JSON.stringify(answer(sys, user)) } }], usage: { prompt_tokens: 1000, completion_tokens: 500 } });
  }
  if (req.url === "/v1/embeddings") {
    return json(res, 200, { data: b.input.map((t, index) => ({ index, embedding: Array.from({ length: 1536 }, (_, i) => Math.sin(i + t.length)) })) });
  }
  if (req.url === "/v3/videos" && req.method === "POST") {
    const id = `v_${videos.size + 1}`; videos.set(id, 0);
    return json(res, 200, { data: { video_id: id, status: "waiting" } });
  }
  const a = req.url.match(/^\/v2\/acts\/([^/]+)\/run-sync-get-dataset-items/);
  if (a) {
    const id = decodeURIComponent(a[1]);
    if (id.includes("comment")) return json(res, 200, Array.from({ length: 12 }, (_, i) => ({ text: `Aku juga ngerasa gagal terus, harus mulai dari mana? hubungi 08123456789${i}`, diggCount: 50 - i, videoWebUrl: "https://tt/1" })));
    if (id.includes("tiktok")) return json(res, 200, Array.from({ length: 10 }, (_, i) => ({ webVideoUrl: `https://www.tiktok.com/@a${i}/video/${i}`, text: `POV kamu resign ${i}`, playCount: i === 3 ? 2000000 : 20000 + i * 1000, diggCount: 900, commentCount: 40, shareCount: 10, authorMeta: { name: `a${i}`, fans: i === 3 ? 5000 : 200000 }, videoMeta: { duration: 28 } })));
    return json(res, 200, Array.from({ length: 6 }, (_, i) => ({ url: `https://www.instagram.com/reel/${i}`, caption: `Reel ${i}`, videoPlayCount: 10000 * (i + 1), likesCount: 300, commentsCount: 12, ownerUsername: `ig${i}` })));
  }
  const m = req.url.match(/^\/v3\/videos\/(.+)$/);
  if (m) return json(res, 200, { data: { video_id: m[1], status: "completed", video_url: `https://cdn.example/${m[1]}.mp4`, subtitle_url: "https://cdn.example/s.srt" } });
  json(res, 404, {});
}).listen(4010, () => console.log("mock on 4010"));
