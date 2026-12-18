import "server-only";
import type { Tx } from "@/lib/db/agent";

export type JobKind =
  | "kb_embed" | "book_research" | "viral_scout" | "conversation_miner"
  | "research_harvest" | "plan_day" | "write_script" | "qc" | "produce" | "video_poll" | "build_publications"
  | "wa_kit" | "follow_up_kit" | "outreach_kit" | "community_kit" | "lead_classify" | "lead_voice" | "render_visuals" | "media_poll"
  | "studio_angles" | "write_scenes" | "render_scene" | "compose_video" | "library_image"
  | "content_package" | "content_discover"
  | "ig_publish" | "ig_token_refresh";

/** Enqueue inside a tenant-scoped transaction (tenant comes from the scope, never from input). */
export async function enqueue(tx: Tx, kind: JobKind, payload: Record<string, unknown>, delaySec = 0) {
  await tx`
    insert into public.jobs (tenant_id, kind, payload, run_after)
    values (app.current_tenant(), ${kind}, ${tx.json(payload as never)}, now() + make_interval(secs => ${delaySec}))`;
}
