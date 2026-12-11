// Mock OpenAI-compatible gateway + HeyGen v3 for local end-to-end tests. No network, no cost.
import http from "node:http";

const json = (res, code, body) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(body)); };
const videos = new Map();

function answer(system, user) {
  if (system.includes("Book Topic Researcher")) {
    const m = user.match(/\[0\][^\n]*\n([^\n]{30,})/);
    const quote = m ? m[1].split(/[.!?]/)[0].trim() : "";
    return { topics: [0, 1, 2].map((i) => ({ title: `Topik buku ${i}`, angle: "sudut", pillar: "Story", audience_question: "kenapa?", quote: i === 0 ? quote : "kutipan karangan yang tidak ada", chunk_ref: 0, hook_ideas: ["hook"] })) };
  }
  if (system.includes("Viral Scout")) return { patterns: [{ title: "POV pivot karier", hook_formula: "POV", structure: ["hook", "cerita", "cta"], duration_s: 30, why_it_works: "relatable", adapt_for_tenant: "cerita penulis" }] };
  if (system.includes("Conversation Miner")) return { insights: [{ title: "Takut mulai lagi", kind: "pain", verbatim_example: "saya takut gagal lagi", content_idea: "3 langkah", frequency_hint: 4 }] };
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

http.createServer(async (req, res) => {
  let body = ""; for await (const c of req) body += c;
  const b = body ? JSON.parse(body) : {};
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
  const m = req.url.match(/^\/v3\/videos\/(.+)$/);
  if (m) return json(res, 200, { data: { video_id: m[1], status: "completed", video_url: `https://cdn.example/${m[1]}.mp4`, subtitle_url: "https://cdn.example/s.srt" } });
  json(res, 404, {});
}).listen(4010, () => console.log("mock on 4010"));
