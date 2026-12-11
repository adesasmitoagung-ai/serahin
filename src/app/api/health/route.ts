import { NextResponse } from "next/server";
import { agentSql } from "@/lib/db/agent";

export const dynamic = "force-dynamic";

/** Liveness + agent DB connectivity check. Reveals no data or secrets. */
export async function GET() {
  try {
    const rows = await agentSql()<{ u: string }[]>`select current_user as u`;
    return NextResponse.json({ ok: true, db: rows[0]?.u === "agent_runtime" });
  } catch (e) {
    const msg = e instanceof Error ? e.message.replace(/postgres(ql)?:\/\/\S+/g, "[url]") : "error";
    return NextResponse.json({ ok: false, db: false, error: msg.slice(0, 200) }, { status: 503 });
  }
}
