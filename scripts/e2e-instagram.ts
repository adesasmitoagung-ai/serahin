/**
 * Uji ujung ke ujung posting Instagram di Postgres lokal dengan Instagram tiruan (scripts/mock-providers.mjs).
 * Tanpa jaringan dan tanpa biaya. Butuh env: ADMIN_DATABASE_URL, AGENT_DATABASE_URL, NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:4010,
 * SUPABASE_SECRET_KEY=mock, INSTAGRAM_APP_ID, INSTAGRAM_APP_SECRET, INSTAGRAM_API_BASE=http://127.0.0.1:4010/ig/api,
 * INSTAGRAM_GRAPH_BASE=http://127.0.0.1:4010/ig/graph. Jalankan: npx tsx --conditions=react-server scripts/e2e-instagram.ts
 */
import postgres from "postgres";
import { runWorker } from "../src/lib/jobs/worker";
import { exchangeCode } from "../src/lib/channels/instagram/api";

const admin = postgres(process.env.ADMIN_DATABASE_URL!, { max: 1 });
const MOCK = "http://127.0.0.1:4010";
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

function check(cond: unknown, msg: string) {
  if (!cond) throw new Error(`GAGAL: ${msg}`);
  console.log("ok:", msg);
}

async function drain() {
  for (let i = 0; i < 12; i++) {
    // Polling container dijadwalkan 20-60 detik ke depan: majukan supaya tes tidak menunggu.
    await admin`update public.jobs set run_after = now() where status = 'queued' and kind like 'ig_%' and run_after < now() + interval '2 hours'`;
    const r = await runWorker(8, 30_000, { heavy: true });
    for (const f of r.filter((x) => !x.ok)) console.log("job gagal", f);
    if (!r.length) break;
  }
}

async function upload(path: string) {
  const res = await fetch(`${MOCK}/storage/v1/object/tenant-files/${path}`, { method: "POST", headers: { "content-type": "image/png" }, body: PNG });
  if (!res.ok) throw new Error("upload mock gagal");
}

async function main() {
  const [t] = await admin`insert into public.tenants (slug, name, code_prefix) values ('ig-e2e','IG E2E','IGE') returning id`;
  await admin`insert into public.tenant_config (tenant_id) values (${t.id})`;
  const owner = "22222222-2222-2222-2222-222222222222";
  await admin`insert into auth.users (id, email) values (${owner}, 'ig-owner@local') on conflict do nothing`;
  await admin`insert into public.memberships (tenant_id, user_id, role) values (${t.id}, ${owner}, 'owner')`;
  await admin`insert into public.tenant_employees (tenant_id, employee_id) values (${t.id}, 'nathan')`;
  const asOwner = <T,>(fn: (tx: postgres.TransactionSql) => Promise<T>) => admin.begin(async (tx) => {
    await tx`select set_config('request.jwt.claim.sub', ${owner}, true)`;
    await tx`set local role authenticated`;
    return fn(tx);
  }) as Promise<T>;

  // 0. Tukar kode login → token jangka panjang + akun (yang dipanggil callback OAuth).
  const ex = await exchangeCode("kode-uji#_");
  check(ex.accountId === "17841400000000001" && ex.username === "serahin.mock" && ex.expiresIn === 5184000 && ex.scopes.includes("instagram_business_content_publish"),
    "kode login ditukar jadi token 60 hari dan akun terbaca");

  // 1. Owner menghubungkan akun (yang dilakukan callback OAuth setelah tukar kode).
  const [{ id: ch }] = await asOwner((tx) => tx`select public.connect_instagram_channel(${t.id}, '17841400000000001', 'serahin.mock',
    'IGlong_mock_token_0123456789abcdef', 5184000, '{instagram_business_basic,instagram_business_content_publish}') as id`);
  check(ch, "akun Instagram terhubung lewat RPC owner");

  // 2. Konten gambar disetujui approver, aset tersimpan di folder tenant, publikasi dijadwalkan.
  let seq = 0;
  async function item(format: string, approved: boolean, assets: number, kind: string) {
    const [ci] = await admin`insert into public.content_items (tenant_id, plan_date, format, platforms, status, hook, approved_at)
      values (${t.id}, current_date, ${format}, '{instagram}', 'ready', ${"Hook " + format}, ${approved ? new Date() : null}) returning id`;
    if (approved) await admin`insert into public.approvals (tenant_id, content_item_id, decision, approver) values (${t.id}, ${ci.id}, 'approved', ${owner})`;
    for (let i = 0; i < assets; i++) {
      const path = `${t.id}/media/${ci.id}-${i}.png`;
      await upload(path);
      await admin`insert into public.assets (tenant_id, content_item_id, kind, provider, status, storage_path, position)
        values (${t.id}, ${ci.id}, ${kind}, 'manual', 'ready', ${path}, ${i})`;
    }
    const [p] = await admin`insert into public.publications (tenant_id, content_item_id, platform, scheduled_at, status, caption, attribution_code, publish_state, channel_id)
      values (${t.id}, ${ci.id}, 'instagram', now() - interval '1 minute', 'scheduled', 'Caption uji', ${"IGE-IG-" + ++seq}, 'queued', ${ch}) returning id`;
    await admin`insert into public.jobs (tenant_id, kind, payload) values (${t.id}, 'ig_publish', ${admin.json({ publication_id: p.id })})`;
    return { item: ci.id as string, pub: p.id as string };
  }
  const image = await item("image", true, 1, "image");
  const carousel = await item("carousel", true, 3, "carousel");
  const story = await item("story", true, 1, "image");
  const reel = await item("video_scenes", true, 1, "video");
  const unapproved = await item("image", false, 1, "image");
  await drain();

  const rows = await admin`select id, status, publish_state, ig_media_type, external_post_id, permalink, publish_error from public.publications where tenant_id = ${t.id}`;
  const row = (id: string) => rows.find((r) => r.id === id)!;
  check(row(image.pub).status === "published" && row(image.pub).ig_media_type === "IMAGE" && row(image.pub).permalink?.startsWith("https://www.instagram.com/"), "foto tayang, permalink tersimpan");
  check(row(carousel.pub).status === "published" && row(carousel.pub).ig_media_type === "CAROUSEL", "carousel 3 slide tayang");
  check(row(reel.pub).status === "published" && row(reel.pub).ig_media_type === "REELS", "video tayang sebagai reels");
  check(row(story.pub).status === "published" && row(story.pub).ig_media_type === "STORIES", "story tayang");
  check(row(unapproved.pub).status === "failed" && /belum disetujui/.test(row(unapproved.pub).publish_error ?? ""), "konten tanpa persetujuan approver tidak diposting");
  const [ci] = await admin`select status from public.content_items where id = ${image.item}`;
  check(ci.status === "published", "status konten ikut published");
  const jpg = await fetch(`${MOCK}/storage/v1/object/tenant-files/${t.id}/ig/${image.pub}-0.jpg`);
  const bytes = Buffer.from(await jpg.arrayBuffer());
  check(jpg.ok && bytes[0] === 0xff && bytes[1] === 0xd8, "gambar PNG diubah ke JPEG sebelum dikirim");

  // 3. Job diulang setelah tayang tidak memposting dua kali.
  await admin`insert into public.jobs (tenant_id, kind, payload) values (${t.id}, 'ig_publish', ${admin.json({ publication_id: image.pub })})`;
  await drain();
  const [again] = await admin`select result from public.jobs where kind = 'ig_publish' and payload->>'publication_id' = ${image.pub} order by created_at desc limit 1`;
  check(JSON.stringify(again.result).includes("sudah tayang"), "posting yang sudah tayang tidak dikirim ulang");
  const [runs] = await admin`select count(*)::int n, count(*) filter (where employee_id is not null)::int owned
                             from public.agent_runs where tenant_id = ${t.id} and agent = 'ig_publish' and ok`;
  check(runs.n === 4 && runs.owned === 4, "kredit dicatat sekali per posting tayang (4), tidak untuk yang gagal atau diulang");
  const [cr] = await admin`select sum(app.run_credits(agent, ok, cost_idr, 100, 3, 30, 150))::int c
                           from public.agent_runs where tenant_id = ${t.id} and agent = 'ig_publish'`;
  check(cr.c === 8, "4 posting tayang = 8 kredit");

  // 4. Perpanjangan token menyimpan token baru di Vault dan menjadwalkan perpanjangan berikutnya.
  await admin`insert into public.jobs (tenant_id, kind, payload) values (${t.id}, 'ig_token_refresh', ${admin.json({ channel_id: ch })})`;
  await drain();
  const [v] = await admin`select secret from vault.secrets where name = ${"channel:" + ch}`;
  check(v.secret === "IGlong_refreshed_mock_token_0123456789", "token diperpanjang dan disimpan di Vault");
  const [next] = await admin`select count(*)::int n from public.jobs where kind = 'ig_token_refresh' and status = 'queued' and run_after > now() + interval '29 days'`;
  check(next.n === 1, "perpanjangan berikutnya terjadwal 30 hari lagi");

  // 5. Token dicabut di Instagram: akun ditandai perlu dihubungkan ulang, posting gagal dengan pesan jelas.
  await admin`update vault.secrets set secret = 'IGexpired' where name = ${"channel:" + ch}`;
  const later = await item("image", true, 1, "image");
  await drain();
  const [c2] = await admin`select status from public.channels where id = ${ch}`;
  const [p2] = await admin`select status, publish_error from public.publications where id = ${later.pub}`;
  check(c2.status === "expired" && p2.status === "failed" && /Hubungkan ulang/.test(p2.publish_error ?? ""), "token dicabut: akun expired, posting gagal dengan arahan hubungkan ulang");

  const leaked = await admin`select count(*)::int n from public.jobs where coalesce(last_error,'') ~ 'IGlong|IGexpired' or result::text ~ 'IGlong|IGexpired'`;
  check(leaked[0].n === 0, "token tidak pernah tercatat di job");
  console.log("SEMUA LULUS");
  await admin.end();
  process.exit(0);
}

main().catch(async (e) => {
  console.error(e);
  await admin.end();
  process.exit(1);
});
