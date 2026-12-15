/**
 * End-to-end pipeline test on a local Postgres with mocked AI/HeyGen.
 * Usage: see supabase/tests/README section in README.md
 */
import postgres from "postgres";
import { runWorker } from "../src/lib/jobs/worker";

const admin = postgres(process.env.ADMIN_DATABASE_URL!, { max: 1 });

async function drain(label: string) {
  for (let i = 0; i < 20; i++) {
    // heavy: true seperti /api/worker, supaya compose_video (ffmpeg) ikut diambil.
    const r = await runWorker(8, 60_000, { heavy: true });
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
  // Owner tenant: persetujuan konten dan RPC Studio berjalan sebagai anggota, bukan superuser.
  const ownerId = "11111111-1111-1111-1111-111111111111";
  await admin`insert into auth.users (id, email) values (${ownerId}, 'owner@local') on conflict do nothing`;
  await admin`insert into public.memberships (tenant_id, user_id, role) values (${t.id}, ${ownerId}, 'owner') on conflict do nothing`;
  const own = { user_id: ownerId };
  const asOwner = async <T,>(fn: (tx: postgres.TransactionSql) => Promise<T>) => admin.begin(async (tx) => {
    await tx`select set_config('request.jwt.claim.sub', ${own.user_id}, true)`;
    await tx`set local role authenticated`;
    return fn(tx);
  });
  // Rekrut karyawan live (Citra sengaja tidak, untuk menguji penjaga rekrutmen di worker).
  await admin`insert into public.tenant_employees (tenant_id, employee_id)
    select ${t.id}, unnest(${["nadia", "hazna", "aiza", "laras", "bima", "arif", "sekar", "tari", "dimas", "nathan", "wulan"]}::text[])`;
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
  await asOwner((tx) => tx`update public.content_items set status='approved' where status='pending_approval'`);
  await admin`insert into public.jobs (tenant_id, kind, payload) select tenant_id, 'produce', jsonb_build_object('item_id', id) from public.content_items where status='approved'`;
  await drain("after produce");
  await admin`update public.jobs set run_after = now() where status='queued'`;
  await drain("after poll+publications");
  const pubs = await admin`select platform, attribution_code, scheduled_at, left(caption, 60) as c, position('AI' in caption) > 0 as ai from public.publications order by scheduled_at limit 6`;
  console.table(pubs);
  const runs = await admin`select agent, count(*)::int n, sum(cost_idr)::int idr from public.agent_runs group by 1`;
  console.table(runs);
  // ---------------------------------------------------------------- Studio Video (angle → scene → QC)
  await admin`insert into public.claim_rules (tenant_id, rule_type, value) values
    (${t.id}, 'blocked', 'sembuh total'), (${t.id}, 'required_text', 'Hasil dapat berbeda')`;
  const [pd] = await admin`insert into public.kb_documents (tenant_id, title, kind, content_text)
    values (${t.id}, 'Info produk: Serum', 'product', 'Nama produk: Serum\n- Mengandung niacinamide 5%\n- Ukuran 20 ml') returning id`;
  await admin`insert into public.jobs (tenant_id, kind, payload) values (${t.id}, 'kb_embed', ${admin.json({ document_id: pd.id })})`;
  await drain("studio: info produk");
  const [{ id: sid }] = await asOwner((tx) => tx`select public.studio_submit(${t.id}, 'jualan', 'produk', '{}', 30, '{tiktok}') as id`);
  await drain("studio: angles");
  const [ang] = await admin`select status, jsonb_array_length(studio->'angles') n from public.content_items where id = ${sid}`;
  if (ang.status !== "pilih_angle" || ang.n !== 3) throw new Error(`studio angles: ${JSON.stringify(ang)}`);
  await asOwner((tx) => tx`select public.studio_pick_angle(${sid}, 1)`);
  await drain("studio: scenes + qc");
  const [st] = await admin`select status, revision, qc_score, credit_estimate, jsonb_array_length(script->'scenes') n, qc from public.content_items where id = ${sid}`;
  if (st.status !== "pending_approval" || st.revision !== 1 || st.n !== 4 || st.credit_estimate !== 140) throw new Error(`studio qc: ${JSON.stringify(st)}`);
  console.log("PASS: Studio angle → scene → QC (1 revisi karena overclaim diblok) → Persetujuan, estimasi", st.credit_estimate, "kredit, skor", st.qc_score);
  await asOwner((tx) => tx`select public.studio_submit(${t.id}, 'edukasi', 'produk', '{}', 45, '{tiktok}')`);
  await drain("studio 45s: angles");
  const [{ id: big }] = await admin`select id from public.content_items where status = 'pilih_angle' limit 1`;
  await asOwner((tx) => tx`select public.studio_pick_angle(${big}, 0)`);
  await drain("studio 45s: scenes + qc");
  const [bg] = await admin`select status, credit_estimate from public.content_items where id = ${big}`;
  if (bg.status !== "butuh_izin" || bg.credit_estimate !== 210) throw new Error(`studio cost cap: ${JSON.stringify(bg)}`);
  console.log("PASS: estimasi 210 kredit > batas 200 → butuh_izin");

  // Render hemat: setujui → suara + gambar per scene → susun MP4 (ffmpeg) → siap terbit.
  const [{ at }] = await admin`select clock_timestamp() as at`;
  await asOwner((tx) => tx`update public.content_items set status = 'approved' where id = ${sid}`);
  await asOwner((tx) => tx`insert into public.jobs (tenant_id, kind, payload) values (${t.id}, 'produce', ${tx.json({ item_id: sid })})`);
  await drain("studio: suara + kirim gambar");
  for (let i = 0; i < 4; i++) { // media_poll dijadwalkan ulang beberapa detik ke depan; percepat.
    await admin`update public.jobs set run_after = now() where status = 'queued'`;
    await drain(`studio: poll gambar + susun video #${i + 1}`);
  }
  const [vid] = await admin`select a.status, a.storage_path, ci.status ci from public.assets a join public.content_items ci on ci.id = a.content_item_id
                            where a.content_item_id = ${sid} and a.kind = 'video'`;
  const [sc] = await admin`select count(*) filter (where kind = 'audio' and status = 'ready')::int au, count(*) filter (where kind = 'image' and status = 'ready')::int im
                           from public.assets where content_item_id = ${sid}`;
  const [spent] = await admin`select coalesce(sum(app.run_credits(agent, ok, cost_idr, 100, 3, 30, 150)), 0)::int c from public.agent_runs
                              where tenant_id = ${t.id} and created_at >= ${at} and agent in ('image_render', 'voice_render')`;
  const renderCredits = spent.c;
  if (!vid || vid.status !== "ready" || !String(vid.storage_path).endsWith("-video.mp4") || vid.ci !== "ready" || sc.au !== 4 || sc.im !== 4 || renderCredits !== 140) {
    throw new Error(`studio render: ${JSON.stringify({ vid, sc, renderCredits })}`);
  }
  console.log("PASS: 4 scene → 4 suara + 4 gambar → MP4 tersusun, biaya render", renderCredits, "kredit");

  await admin`insert into public.jobs (tenant_id, kind, payload) values (${t.id}, 'outreach_kit', ${admin.json({})})`;
  await drain("outreach_kit without Citra hired");
  const [gate] = await admin`select status, attempts, last_error from public.jobs where kind = 'outreach_kit'`;
  if (gate.status !== "failed" || gate.attempts !== 1 || !String(gate.last_error).includes("belum direkrut")) throw new Error(`hire gate not enforced: ${JSON.stringify(gate)}`);
  console.log("PASS: job of an unhired employee fails once, no retry:", gate.last_error);
  const failed = await admin`select kind, last_error from public.jobs where status <> 'done'`;
  console.log("not done jobs", failed);
  await admin.end();
  process.exit(0);
}
main().catch((e) => { console.error(e); process.exit(1); });
