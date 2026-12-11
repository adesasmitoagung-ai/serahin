import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { runWorker } from "@/lib/jobs/worker";
import { agentSql } from "@/lib/db/agent";

export const maxDuration = 300;

/** Called every minute by a scheduler (Vercel Cron or Supabase pg_cron + pg_net). */
async function handle(req: NextRequest) {
  if (!(await authorized(req))) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const results = await runWorker(4, 240_000);
  return NextResponse.json({ ran: results.length, results });
}
async function authorized(req: NextRequest): Promise<boolean> {
  const h = req.headers.get("authorization") ?? "";
  const token = h.startsWith("Bearer ") ? h.slice(7) : "";
  if (!token) return false;
  const secret = env.cronSecret();
  if (secret) return token === secret;
  // No env secret: verify against Supabase Vault so the secret never leaves the database.
  const rows = await agentSql()<{ ok: boolean }[]>`select app.verify_cron_token(${token}) as ok`;
  return rows[0]?.ok === true;
}

export const GET = handle;
export const POST = handle;
