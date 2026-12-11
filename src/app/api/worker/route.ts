import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { runWorker } from "@/lib/jobs/worker";

export const maxDuration = 300;

/** Called every minute by a scheduler (Vercel Cron or Supabase pg_cron + pg_net). */
async function handle(req: NextRequest) {
  if (req.headers.get("authorization") !== `Bearer ${env.cronSecret()}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const results = await runWorker(4, 240_000);
  return NextResponse.json({ ran: results.length, results });
}
export const GET = handle;
export const POST = handle;
