import "server-only";
import type { Tx } from "@/lib/db/agent";
import { loadTenantContext } from "@/lib/agents/run";
import { imageModel, submitImage } from "@/lib/media/gateway";
import { getObject, putObject, signedObjectUrl } from "@/lib/media/store";
import { defaultVoice, isVoice, synthesize, ttsConfigured, TTS_MISSING } from "@/lib/media/tts";
import { composeVideo } from "@/lib/media/compose";
import { usdToIdr } from "@/lib/media/gateway";
import { employeeIdForRun } from "@/lib/workforce/catalog";
import { enqueue } from "./queue";
import { photosOf } from "./studio";

/**
 * Studio Video PR 4: render mode hemat untuk video yang sudah disetujui.
 *   render_scene  → 1 gambar per scene (APIMart, dipoll media_poll) + suara narator per scene (Google TTS)
 *   compose_video → gambar + suara + teks layar disusun ffmpeg menjadi MP4 di storage tenant
 * Semua file di `tenant-files/<tenant_id>/...`; tenant diambil dari scope job, tidak dari input.
 */
type Job = { id: string; tenant_id: string; payload: Record<string, unknown> };
type Scene = { visual: string; image_prompt?: string; voiceover: string; on_screen_text?: string };

function imagePrompt(s: Scene, brand: { name: string; primary?: string }, face = false) {
  return [
    s.image_prompt || s.visual,
    "Vertical 9:16 photo for Indonesian social media, realistic, natural light, clean composition.",
    brand.primary ? `Subtle accent color ${brand.primary}.` : "",
    face
      ? "The presenter is the AI-generated person in the reference image: keep the same face, hair, and identity. No readable text, no captions, no logos, no watermark."
      : "No readable text, no captions, no logos, no watermark, no real person's face.",
  ].filter(Boolean).join(" ");
}

export async function renderScenes(tx: Tx, job: Job) {
  const id = String(job.payload.item_id);
  const [item] = await tx`select id, status, revision, script, character_id, source_mode, studio from public.content_items
                          where id = ${id} and format = 'video_scenes'`;
  if (!item) return { skipped: "bukan video Studio" };
  if (item.source_mode === "naskah") return { skipped: "naskah saja" };
  if (!["approved", "producing", "failed"].includes(item.status)) return { skipped: item.status };
  const scenes = ((item.script?.scenes ?? []) as Scene[]);
  if (!scenes.length) throw new Error("naskah belum punya scene");
  // Cek key suara dulu supaya tidak ada gambar berbayar yang terbuang.
  if (!(await ttsConfigured())) throw new Error(TTS_MISSING);
  // Mode foto: gambar scene = foto dari Perpustakaan aset tenant ini (RLS worker = tenant job), tanpa render berbayar.
  const fromLibrary = item.source_mode === "foto";
  const photoIds = fromLibrary ? photosOf(item.studio ?? {}).map((p) => p.id).filter((x) => /^[0-9a-f-]{36}$/.test(String(x))) : [];
  const library = photoIds.length
    ? await tx`select id, storage_path from public.media_library where id = any(${photoIds}::uuid[])` : [];
  const photoPaths = photoIds.map((pid) => library.find((r) => r.id === pid)?.storage_path as string | undefined)
    .filter((p): p is string => !!p && p.startsWith(`${job.tenant_id}/library/`));
  if (fromLibrary && !photoPaths.length) throw new Error("Foto untuk video ini tidak ditemukan di Perpustakaan aset (mungkin sudah dihapus).");

  if (job.payload.force) {
    await tx`update public.assets set status = 'failed', meta = meta || ${tx.json({ superseded: true })}
             where content_item_id = ${id} and scene_index is not null and status <> 'rendering'`;
  }
  const [{ n }] = await tx`select count(*)::int as n from public.assets where content_item_id = ${id} and scene_index is not null
                           and status in ('rendering','ready') and coalesce((meta->>'revision')::int, 0) = ${item.revision}
                           and not coalesce((meta->>'superseded')::boolean, false)`;
  if (n) return { skipped: "scene revisi ini sudah dirender" };
  // Bahan dari revisi lama disimpan sebagai riwayat, tidak ikut disusun.
  await tx`update public.assets set meta = meta || ${tx.json({ superseded: true })}
           where content_item_id = ${id} and scene_index is not null and coalesce((meta->>'revision')::int, 0) <> ${item.revision}`;
  await tx`update public.content_items set status = 'producing' where id = ${id}`;

  const ctx = await loadTenantContext(tx);
  const brand = { name: ctx.name, ...((ctx.raw.branding ?? {}) as { primary?: string }) };
  const [character] = item.character_id
    ? await tx`select c.voice, m.storage_path as face from public.studio_characters c
               left join public.media_library m on m.id = c.photo_id
               where c.id = ${String(item.character_id)}` : [];
  const voice = isVoice(character?.voice) ? character.voice : defaultVoice();
  // Model AI: wajah karakter (aset tenant ini) jadi acuan tiap gambar scene supaya orangnya konsisten.
  const face = typeof character?.face === "string" && character.face.startsWith(`${job.tenant_id}/library/`)
    ? await signedObjectUrl(job.tenant_id, character.face, 3600) : null;

  for (let i = 0; i < scenes.length; i++) {
    const s = scenes[i];
    const audio = await synthesize(s.voiceover, voice);
    const path = await putObject(job.tenant_id, `studio/${id}/r${item.revision}-voice${i}.wav`, audio.wav, "audio/wav");
    await tx`insert into public.assets (tenant_id, content_item_id, kind, provider, status, position, scene_index, storage_path, meta)
             values (app.current_tenant(), ${id}, 'audio', 'tts', 'ready', ${i}, ${i}, ${path},
                     ${tx.json({ revision: item.revision, seconds: audio.seconds, voice, chars: audio.chars })})`;
    await tx`insert into public.agent_runs (tenant_id, job_id, agent, employee_id, model, input_tokens, output_tokens, cost_usd, cost_idr, duration_ms, ok, error)
             values (app.current_tenant(), ${job.id}, 'voice_render', ${employeeIdForRun("voice_render")}, ${audio.model},
                     ${audio.inputTokens}, ${audio.outputTokens}, ${audio.usd}, ${usdToIdr(audio.usd)}, 0, true, null)`;
    if (fromLibrary) {
      await tx`insert into public.assets (tenant_id, content_item_id, kind, provider, status, position, scene_index, storage_path, meta)
               values (app.current_tenant(), ${id}, 'image', 'library', 'ready', ${i}, ${i}, ${photoPaths[i % photoPaths.length]},
                       ${tx.json({ revision: item.revision, from: "media_library" })})`;
      continue;
    }
    const prompt = imagePrompt(s, brand, !!face);
    const taskId = await submitImage(prompt, "9:16", face ? [face] : []);
    await tx`insert into public.assets (tenant_id, content_item_id, kind, provider, provider_job_id, status, position, scene_index, meta)
             values (app.current_tenant(), ${id}, 'image', 'apimart', ${taskId}, 'rendering', ${i}, ${i},
                     ${tx.json({ prompt, model: imageModel(), revision: item.revision, face: !!face })})`;
  }
  if (fromLibrary) {
    await enqueue(tx, "compose_video", { item_id: id });
    return { scenes: scenes.length, voice, photos: photoPaths.length };
  }
  await enqueue(tx, "media_poll", { item_id: id, n: 0 }, 20);
  return { scenes: scenes.length, voice };
}

export async function composeStudioVideo(tx: Tx, job: Job) {
  const id = String(job.payload.item_id);
  const [item] = await tx`select id, status, revision, script, source_mode from public.content_items where id = ${id} and format = 'video_scenes'`;
  if (!item || item.status !== "producing") return { skipped: item?.status ?? "tidak ada" };
  const scenes = ((item.script?.scenes ?? []) as Scene[]);
  const rows = await tx`select kind, scene_index, storage_path, url, meta from public.assets
                        where content_item_id = ${id} and scene_index is not null and status = 'ready'
                          and coalesce((meta->>'revision')::int, 0) = ${item.revision}
                          and not coalesce((meta->>'superseded')::boolean, false)`;
  const pick = (kind: string, i: number) => rows.find((r) => r.kind === kind && r.scene_index === i);
  const parts = [];
  for (let i = 0; i < scenes.length; i++) {
    const img = pick("image", i), voice = pick("audio", i);
    if (!img || !voice) throw new Error(`bahan scene ${i + 1} belum lengkap`);
    const image = img.storage_path ? await getObject(job.tenant_id, img.storage_path) : await download(img.url);
    const audio = await getObject(job.tenant_id, voice.storage_path);
    parts.push({ image, audio, audioSeconds: Number(voice.meta?.seconds ?? 3), text: scenes[i].on_screen_text ?? "" });
  }
  const [cfg] = await tx`select video_ai_label from public.tenant_config where tenant_id = app.current_tenant()`;
  const { mp4, seconds } = await composeVideo(parts, { aiLabel: !!cfg?.video_ai_label, motion: item.source_mode === "foto" });
  const path = await putObject(job.tenant_id, `studio/${id}/r${item.revision}-video.mp4`, mp4, "video/mp4");
  await tx`insert into public.assets (tenant_id, content_item_id, kind, provider, status, storage_path, meta)
           values (app.current_tenant(), ${id}, 'video', 'compose', 'ready', ${path},
                   ${tx.json({ revision: item.revision, seconds, bytes: mp4.length })})`;
  await tx`update public.content_items set status = 'ready' where id = ${id}`;
  await enqueue(tx, "build_publications", { item_id: id });
  return { seconds, bytes: mp4.length };
}

async function download(url: string | null): Promise<Buffer> {
  if (!url || !/^https:\/\//.test(url)) throw new Error("file gambar tidak tersedia");
  const res = await fetch(url, { signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`Unduh gambar ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}
