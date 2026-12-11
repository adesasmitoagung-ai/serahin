/**
 * End-to-end pipeline test on a local Postgres with mocked AI/HeyGen.
 * Usage: see supabase/tests/README section in README.md
 */
import postgres from "postgres";
import { runWorker } from "../src/lib/jobs/worker";

const admin = postgres(process.env.ADMIN_DATABASE_URL!, { max: 1 });

async function drain(label: string) {
  for (let i = 0; i < 20; i++) {
    const r = await runWorker(8, 20_000);
    const fails = r.filter((x) => !x.ok);
    if (fails.length) console.log(label, "FAILURES", fails);
    if (!r.length) break;
  }
  const counts = await admin`select status, count(*)::int from public.content_items group by 1 order by 1`;
  console.log(label, Object.fromEntries(counts.map((c) => [c.status, c.count])));
}

async function main() {
  const [t] = await admin`insert into public.tenants (slug, name, code_prefix) values ('fight-for-it','Fight For It','FFI') returning id`;
  await admin`insert into public.tenant_config (tenant_id, avatar, offer, voice) values (${t.id},
    ${admin.json({ provider: "heygen", avatar_id: "av_1", voice_id: "vo_1" })},
    ${admin.json({ buy_url: "https://toko.example/fight-for-it", wa_number: "0812345678" })},
    ${admin.json({ tone: "hangat", pillars: ["Story", "Author", "Community"], forbidden: ["dijamin sukses"], language: "id" })})`;
  const book = Array.from({ length: 12 }, (_, i) => `Bab ${i + 1} Bertahan\n\nSetiap orang punya alasan untuk terus berjuang walau jatuh berkali-kali. Paragraf ${i} menceritakan perjalanan penulis keluar dari zona nyaman.`).join("\n\n");
  const [doc] = await admin`insert into public.kb_documents (tenant_id, title, content_text) values (${t.id}, 'naskah.txt', ${book}) returning id`;
  await admin`insert into public.jobs (tenant_id, kind, payload) values
    (${t.id}, 'kb_embed', ${admin.json({ document_id: doc.id })})`;
  await drain("after kb_embed");
  await admin`insert into public.jobs (tenant_id, kind, payload) values
    (${t.id}, 'book_research', ${admin.json({ chunks: 4 })}),
    (${t.id}, 'viral_scout', ${admin.json({ notes: "video POV 2jt views" })}),
    (${t.id}, 'conversation_miner', ${admin.json({ transcript: "Budi 081234567890: saya takut gagal lagi" })})`;
  await drain("after research");
  await admin`update public.tenant_config set research = research || ${admin.json({ enabled: true, hashtags: ["fightforit", "resiliensi"], keywords: ["bangkit dari gagal"], platforms: ["tiktok", "instagram"], monthly_budget_idr: 300000 })}`;
  await admin`insert into public.jobs (tenant_id, kind, payload) values (${t.id}, 'research_harvest', ${admin.json({})})`;
  await drain("after research_harvest");
  const rh = await admin`select result from public.jobs where kind='research_harvest'`;
  console.log("research_harvest", JSON.stringify(rh[0]?.result));
  await admin`insert into public.jobs (tenant_id, kind, payload) values (${t.id}, 'research_harvest', ${admin.json({})})`;
  await drain("research_harvest again (should hit cache)");
  const spend = await admin`select agent, count(*)::int n, sum(cost_idr)::int idr from public.agent_runs where agent like 'research:%' group by 1`;
  console.table(spend);
  const leak = await admin`select count(*)::int c from public.signals where payload::text ~ '0812345678'`;
  if (leak[0].c) throw new Error("phone leaked from comments");
  const sig = await admin`select source_type, title, payload->>'quote' as quote from public.signals order by created_at`;
  console.log("signals", sig.map((s) => `${s.source_type}:${s.title}:${s.quote ?? ""}`));
  const conv = await admin`select payload::text as p from public.signals where source_type='conversation'`;
  if (conv.some((c) => c.p.includes("081234567890"))) throw new Error("phone number leaked to signals");

  await admin`insert into public.jobs (tenant_id, kind, payload) values (${t.id}, 'plan_day', ${admin.json({ date: "2026-12-16" })})`;
  await drain("after plan+script+qc");
  await admin`update public.content_items set status='approved' where status='pending_approval'`;
  await admin`insert into public.jobs (tenant_id, kind, payload) select tenant_id, 'produce', jsonb_build_object('item_id', id) from public.content_items where status='approved'`;
  await drain("after produce");
  await admin`update public.jobs set run_after = now() where status='queued'`;
  await drain("after poll+publications");
  const pubs = await admin`select platform, attribution_code, scheduled_at, left(caption, 60) as c, position('AI' in caption) > 0 as ai from public.publications order by scheduled_at limit 6`;
  console.table(pubs);
  const runs = await admin`select agent, count(*)::int n, sum(cost_idr)::int idr from public.agent_runs group by 1`;
  console.table(runs);
  const failed = await admin`select kind, last_error from public.jobs where status <> 'done'`;
  console.log("not done jobs", failed);
  await admin.end();
  process.exit(0);
}
main().catch((e) => { console.error(e); process.exit(1); });
