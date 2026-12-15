import type { supabaseServer } from "@/lib/supabase/server";
import { employee } from "@/lib/workforce/catalog";
import { ROOMS, TEAM, type Room } from "@/lib/team";
import { VOCAB, say, type Vocab } from "./vocab";

/**
 * Susunan tim per divisi untuk sidebar & Beranda. Satu sumber untuk semua tenant:
 * yang berbeda hanya karyawan aktif dan data tenant itu sendiri.
 * Status selalu diturunkan dari baris nyata (jobs, content_items), tidak pernah disimulasikan.
 */
export type RosterStatus = "work" | "you" | "idle" | "soon";
export const ROSTER_LABEL: Record<RosterStatus, string> = { work: "Bekerja", you: "Menunggu Anda", idle: "Siaga", soon: "Segera" };

/** Fakta ringan yang cukup untuk status sidebar. */
export type RosterFacts = {
  /** job kind yang sedang queued/running di tenant ini */
  running: string[];
  /** jumlah content_items per status */
  items: Record<string, number>;
};

export type RosterPerson = { id: string; name: string; role: string; color: string; status: RosterStatus | null; note: string | null };
export type RosterGroup = { room: Room; name: string; desc: string; people: RosterPerson[] };

/** Langkah yang menunggu keputusan pemilik, per karyawan (id lama di lib/team). */
const WAITS: Record<string, [string, string][]> = {
  tari: [["pending_approval", "konten menunggu persetujuan"]],
  arif: [["pilih_angle", "video menunggu pilihan angle"]],
  dimas: [["butuh_izin", "video butuh izin biaya"]],
};

function statusOf(legacy: string, kinds: string[], soon: boolean, f: RosterFacts): { status: RosterStatus; note: string | null } {
  if (soon) return { status: "soon", note: null };
  const wait = (WAITS[legacy] ?? []).find(([s]) => (f.items[s] ?? 0) > 0);
  if (wait) return { status: "you", note: `${f.items[wait[0]]} ${wait[1]}` };
  if (kinds.some((k) => f.running.includes(k))) return { status: "work", note: null };
  return { status: "idle", note: null };
}

/** Karyawan aktif dikelompokkan per divisi. Tanpa `facts` (mis. pratinjau admin) status dikosongkan. */
export function teamRoster(active: ReadonlySet<string>, facts?: RosterFacts, v: Vocab = VOCAB.umum): RosterGroup[] {
  return ROOMS.map((r) => ({
    room: r.id, name: r.name, desc: say(r.desc, v),
    people: TEAM.filter((m) => m.room === r.id).flatMap((m) => {
      const e = employee(m.id);
      if (!e || !active.has(e.id)) return [];
      const s = facts ? statusOf(m.id, m.kinds, e.status === "soon", facts) : null;
      return [{ id: e.id, name: m.name, role: say(m.role, v), color: m.color, status: s?.status ?? null, note: s?.note ?? null }];
    }),
  })).filter((g) => g.people.length > 0);
}

/** Muat fakta status sidebar untuk satu tenant (2 kueri ringan, dibatasi RLS anggota). */
export async function rosterFacts(
  supabase: Awaited<ReturnType<typeof supabaseServer>>,
  tenantId: string,
): Promise<RosterFacts> {
  const [jobs, items] = await Promise.all([
    supabase.from("jobs").select("kind").eq("tenant_id", tenantId).in("status", ["queued", "running"]).limit(200),
    supabase.from("content_items").select("status").eq("tenant_id", tenantId).in("status", ["pending_approval", "pilih_angle", "butuh_izin"]).limit(1000),
  ]);
  const counts: Record<string, number> = {};
  for (const i of items.data ?? []) counts[i.status] = (counts[i.status] ?? 0) + 1;
  return { running: (jobs.data ?? []).map((j) => j.kind), items: counts };
}
