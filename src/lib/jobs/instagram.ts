import "server-only";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import type { Tx } from "@/lib/db/agent";
import { ffmpegPath } from "@/lib/media/compose";
import { getObject, putObject, signedObjectUrl } from "@/lib/media/store";
import {
  InstagramError, containerStatus, createContainer, mediaPermalink, publishContainer, publishingQuota, refreshToken,
  type ContainerInput,
} from "@/lib/channels/instagram/api";
import { employeeIdForRun } from "@/lib/workforce/catalog";
import { enqueue } from "./queue";

/**
 * Nathan memposting ke Instagram lewat Instagram API with Instagram Login.
 *
 * Syarat posting otomatis (semua dicek ulang di sini, bukan hanya di tombol):
 * - publikasi Instagram berstatus `scheduled` (owner/admin/approver menandainya),
 * - keputusan terakhir di tabel approvals untuk konten itu `approved` (tabel ini hanya bisa ditulis approver),
 * - tenant punya akun Instagram aktif yang terhubung lewat API.
 *
 * Job berjalan di dalam transaksi, jadi efek ke Meta dibuat aman diulang:
 * tahap 1 membuat container dan menyimpan id-nya, tahap 2 (job terpisah) memeriksa status lalu menerbitkan.
 * Bila tahap 2 diulang setelah Meta sudah menerbitkan, status container `PUBLISHED` dan posting tidak dikirim dua kali.
 */
type Job = { id: string; tenant_id: string; payload: Record<string, unknown>; attempts: number };
type Channel = { id: string; external_account_id: string; token_expires_at: Date | null; token_refreshed_at: Date | null };
type Pub = {
  id: string; content_item_id: string; channel_id: string | null; platform: string; status: string; scheduled_at: Date | null;
  caption: string | null; ig_container_id: string | null; ig_media_type: string | null; publish_state: string | null;
  publish_attempts: number; format: string;
};

const UUID = /^[0-9a-f-]{36}$/;
const VIDEO_FORMATS = ["video_avatar", "video_ai", "video_quote", "video_scenes"];
const MAX_POLLS = 15; // ±15 menit menunggu Meta memproses video
const URL_SECONDS = 6 * 3600; // link file untuk Meta; container dibuat dan diproses jauh sebelum ini habis
const run = promisify(execFile);

export async function igPublish(tx: Tx, job: Job) {
  const pubId = String(job.payload.publication_id ?? "");
  if (!UUID.test(pubId)) throw new Error("publication_id tidak valid");
  const [pub] = (await tx`
    select p.id, p.content_item_id, p.channel_id, p.platform, p.status, p.scheduled_at, p.caption, p.ig_container_id,
           p.ig_media_type, p.publish_state, p.publish_attempts, ci.format
      from public.publications p join public.content_items ci on ci.id = p.content_item_id
     where p.id = ${pubId}`) as unknown as Pub[];
  if (!pub || pub.platform !== "instagram") return { skipped: "bukan publikasi Instagram" };
  if (pub.status === "published" || pub.publish_state === "published") return { skipped: "sudah tayang" };
  if (pub.status !== "scheduled" || !pub.publish_state) return { skipped: "tidak lagi dijadwalkan untuk posting otomatis" };

  const [last] = await tx`select decision from public.approvals where content_item_id = ${pub.content_item_id}
                          order by created_at desc limit 1`;
  if (last?.decision !== "approved") return fail(tx, pub, "Konten belum disetujui approver, jadi tidak diposting.");

  // Belum waktunya (jadwal diubah setelah job dibuat): tunggu sampai jadwal.
  const wait = pub.scheduled_at ? Math.floor((new Date(pub.scheduled_at).getTime() - Date.now()) / 1000) : 0;
  if (!pub.ig_container_id && wait > 60) {
    await enqueue(tx, "ig_publish", { publication_id: pub.id }, wait);
    return { waiting_until: pub.scheduled_at };
  }

  const [ch] = (await tx`
    select id, external_account_id, token_expires_at, token_refreshed_at from public.channels
     where platform = 'instagram' and publish_via = 'api' and status in ('active','error') and external_account_id is not null
     order by (id = ${pub.channel_id}) desc nulls last, connected_at desc nulls last limit 1`) as unknown as Channel[];
  if (!ch) return fail(tx, pub, "Akun Instagram belum terhubung atau sudah diputus. Hubungkan di halaman Jadwal.");

  try {
    const token = await tokenFor(tx, ch);
    if (!pub.ig_container_id) return await createStep(tx, job, pub, ch, token);
    return await pollStep(tx, job, pub, ch, token, Number(job.payload.n ?? 0));
  } catch (e) {
    if (e instanceof InstagramError && e.tokenInvalid) {
      await tx`update public.channels set status = 'expired', last_error = ${e.message.slice(0, 300)} where id = ${ch.id}`;
      return fail(tx, pub, "Izin Instagram sudah habis atau dicabut. Hubungkan ulang akun di halaman Jadwal.");
    }
    // Gangguan sementara: biarkan worker mengulang; pada percobaan terakhir catat penyebabnya di publikasi.
    if (job.attempts >= 3) return fail(tx, pub, (e as Error).message);
    throw e;
  }
}

/** Token akun dari Vault; diperpanjang di tempat bila sisa masa berlakunya kurang dari 7 hari. */
async function tokenFor(tx: Tx, ch: Channel): Promise<string> {
  const [row] = await tx`select app.channel_token(${ch.id}) as t`;
  const token = row?.t as string | null;
  if (!token) throw new InstagramError("Token Instagram tidak ditemukan.", 401, 190);
  const soon = ch.token_expires_at && new Date(ch.token_expires_at).getTime() < Date.now() + 7 * 86400_000;
  const oldEnough = !ch.token_refreshed_at || new Date(ch.token_refreshed_at).getTime() < Date.now() - 86400_000;
  if (!soon || !oldEnough) return token;
  try {
    const r = await refreshToken(token);
    await tx`select app.store_channel_token(${ch.id}, ${r.token}, ${r.expiresIn})`;
    return r.token;
  } catch (e) {
    if (e instanceof InstagramError && e.tokenInvalid) throw e;
    return token; // perpanjangan gagal sementara: token lama masih berlaku
  }
}

async function createStep(tx: Tx, job: Job, pub: Pub, ch: Channel, token: string) {
  const quota = await publishingQuota(token, ch.external_account_id);
  if (quota && quota.used >= quota.total) {
    await enqueue(tx, "ig_publish", { publication_id: pub.id }, 3600);
    return { waiting: "kuota posting Instagram 24 jam sudah penuh" };
  }
  const caption = (pub.caption ?? "").slice(0, 2200);
  const media = await mediaFor(tx, job.tenant_id, pub);
  let input: ContainerInput;
  let type: string;
  if (media.kind === "video") {
    input = { kind: "REELS", videoUrl: media.urls[0], caption };
    type = "REELS";
  } else if (pub.format === "story") {
    input = { kind: "STORIES", imageUrl: media.urls[0] };
    type = "STORIES";
  } else if (media.urls.length > 1) {
    const children: string[] = [];
    for (const url of media.urls) children.push(await createContainer(token, ch.external_account_id, { kind: "IMAGE", imageUrl: url, carouselItem: true }));
    input = { kind: "CAROUSEL", children, caption };
    type = "CAROUSEL";
  } else {
    input = { kind: "IMAGE", imageUrl: media.urls[0], caption };
    type = "IMAGE";
  }
  const containerId = await createContainer(token, ch.external_account_id, input);
  await tx`update public.publications set ig_container_id = ${containerId}, ig_media_type = ${type}, channel_id = ${ch.id},
           publish_state = 'container', publish_error = null, publish_attempts = publish_attempts + 1 where id = ${pub.id}`;
  await enqueue(tx, "ig_publish", { publication_id: pub.id, n: 0 }, type === "REELS" ? 60 : 20);
  return { container: true, type };
}

async function pollStep(tx: Tx, job: Job, pub: Pub, ch: Channel, token: string, n: number) {
  const st = await containerStatus(token, String(pub.ig_container_id));
  if (st.status === "FINISHED") {
    const mediaId = await publishContainer(token, ch.external_account_id, String(pub.ig_container_id));
    const permalink = await mediaPermalink(token, mediaId);
    return published(tx, job, pub, mediaId, permalink);
  }
  if (st.status === "PUBLISHED") return published(tx, job, pub, null, null); // ulangan setelah Meta sudah menerbitkan
  if (st.status === "IN_PROGRESS") {
    if (n >= MAX_POLLS) return fail(tx, pub, "Instagram memproses file terlalu lama. Coba jadwalkan ulang.");
    await enqueue(tx, "ig_publish", { publication_id: pub.id, n: n + 1 }, 60);
    return { processing: true, n };
  }
  if (st.status === "EXPIRED" && pub.publish_attempts < 3) {
    // Container lewat 24 jam: buat ulang dari awal.
    await tx`update public.publications set ig_container_id = null, publish_state = 'queued' where id = ${pub.id}`;
    await enqueue(tx, "ig_publish", { publication_id: pub.id }, 5);
    return { recreate: true };
  }
  return fail(tx, pub, `Instagram menolak file: ${st.detail ?? st.status}`.slice(0, 300));
}

/**
 * Tandai tayang dan catat satu baris agent_runs untuk penagihan kredit (tarif CREDIT_PER_IG_POST, bawaan 2).
 * Baris hanya ditulis saat publikasi berpindah ke `published`, jadi ulangan job tidak memotong kredit dua kali.
 */
async function published(tx: Tx, job: Job, pub: Pub, mediaId: string | null, permalink: string | null) {
  const moved = await tx`update public.publications set status = 'published', publish_state = 'published', publish_error = null,
           external_post_id = coalesce(${mediaId}, external_post_id), permalink = coalesce(${permalink}, permalink),
           published_at = now() where id = ${pub.id} and publish_state is distinct from 'published' returning id`;
  await tx`update public.content_items set status = 'published' where id = ${pub.content_item_id}`;
  if (moved.length) {
    await tx`insert into public.agent_runs (tenant_id, job_id, agent, employee_id, model, input_tokens, output_tokens, cost_usd, cost_idr, duration_ms, ok, error)
             values (app.current_tenant(), ${job.id}, 'ig_publish', ${employeeIdForRun("ig_publish")}, 'instagram-graph',
                     0, 0, 0, 0, 0, true, null)`;
  }
  return { published: true, media_id: mediaId, charged: moved.length > 0 };
}

async function fail(tx: Tx, pub: Pub, message: string) {
  await tx`update public.publications set publish_state = 'error', status = 'failed', publish_error = ${message.slice(0, 300)}
           where id = ${pub.id}`;
  return { failed: message };
}

/**
 * File untuk Meta sebagai link bertanda tangan ke folder tenant (bucket privat, tidak pernah publik).
 * Gambar diubah ke JPEG karena Instagram hanya menerima JPEG untuk foto.
 */
async function mediaFor(tx: Tx, tenantId: string, pub: Pub): Promise<{ kind: "video" | "image"; urls: string[] }> {
  if (VIDEO_FORMATS.includes(pub.format)) {
    const [v] = await tx`select storage_path, url from public.assets where content_item_id = ${pub.content_item_id}
                          and kind = 'video' and status = 'ready' order by created_at desc limit 1`;
    if (v?.storage_path) return { kind: "video", urls: [await signedObjectUrl(tenantId, v.storage_path, URL_SECONDS)] };
    if (typeof v?.url === "string" && v.url.startsWith("https://")) return { kind: "video", urls: [v.url] };
    throw new Error("File video belum siap atau belum tersimpan.");
  }
  const kind = pub.format === "carousel" ? "carousel" : "image";
  const rows = await tx`select id, storage_path, url from public.assets where content_item_id = ${pub.content_item_id}
                         and kind = ${kind} and status = 'ready' order by position, created_at limit 10`;
  if (!rows.length) throw new Error("File gambar belum siap.");
  const urls: string[] = [];
  for (const [i, r] of rows.entries()) {
    const src = r.storage_path ? await getObject(tenantId, r.storage_path) : await download(r.url);
    const path = await putObject(tenantId, `ig/${pub.id}-${i}.jpg`, await toJpeg(src), "image/jpeg");
    urls.push(await signedObjectUrl(tenantId, path, URL_SECONDS));
  }
  return { kind: "image", urls };
}

async function download(url: unknown): Promise<Buffer> {
  if (typeof url !== "string" || !url.startsWith("https://")) throw new Error("File gambar tidak tersedia.");
  const res = await fetch(url, { signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`Unduh gambar ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

const isJpeg = (b: Buffer) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;

async function toJpeg(src: Buffer): Promise<Buffer> {
  if (isJpeg(src)) return src;
  const bin = ffmpegPath();
  if (!bin) throw new Error("ffmpeg tidak tersedia untuk mengubah gambar ke JPEG.");
  const dir = await mkdtemp(join(tmpdir(), "ig-"));
  try {
    await writeFile(join(dir, "in"), src);
    await run(bin, ["-y", "-loglevel", "error", "-i", join(dir, "in"), "-frames:v", "1", "-q:v", "2", join(dir, "out.jpg")], { timeout: 60_000 });
    return await readFile(join(dir, "out.jpg"));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** Perpanjang token tiap 30 hari supaya tidak habis (±60 hari); token mati → akun ditandai perlu dihubungkan ulang. */
export async function igTokenRefresh(tx: Tx, job: Job) {
  const id = String(job.payload.channel_id ?? "");
  if (!UUID.test(id)) throw new Error("channel_id tidak valid");
  const [ch] = await tx`select id, status from public.channels where id = ${id} and platform = 'instagram' and publish_via = 'api'`;
  if (!ch || !["active", "error"].includes(ch.status)) return { skipped: "akun tidak lagi terhubung" };
  const [row] = await tx`select app.channel_token(${id}) as t`;
  if (!row?.t) return { skipped: "token tidak ada" };
  try {
    const r = await refreshToken(String(row.t));
    await tx`select app.store_channel_token(${id}, ${r.token}, ${r.expiresIn})`;
  } catch (e) {
    if (e instanceof InstagramError && e.tokenInvalid) {
      await tx`update public.channels set status = 'expired', last_error = ${e.message.slice(0, 300)} where id = ${id}`;
      return { expired: true };
    }
    if (job.attempts < 3) throw e;
    await tx`update public.channels set status = 'error', last_error = ${(e as Error).message.slice(0, 300)} where id = ${id}`;
  }
  const [other] = await tx`select 1 from public.jobs where kind = 'ig_token_refresh' and status = 'queued'
                            and payload->>'channel_id' = ${id} and id <> ${job.id} limit 1`;
  if (!other) await enqueue(tx, "ig_token_refresh", { channel_id: id }, 30 * 86400);
  return { refreshed: true };
}
