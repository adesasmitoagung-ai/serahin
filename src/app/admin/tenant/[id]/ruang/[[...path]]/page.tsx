import { notFound } from "next/navigation";
import { loadFeature, tenantSlugForAdmin } from "@/lib/workspace/context";
import type { WorkspaceCtx } from "@/lib/workspace/context";
import { KantorView } from "@/features/workspace/kantor";
import { PersetujuanView } from "@/features/workspace/persetujuan";
import { AturanView } from "@/features/workspace/aturan";
import { IdeKontenView } from "@/features/workspace/ide-konten";
import { AntreanView } from "@/features/workspace/kanal-antrean";
import { AkunView } from "@/features/workspace/kanal-akun";
import { KalenderView } from "@/features/workspace/kanal-kalender";
import { KinerjaView } from "@/features/workspace/kanal-kinerja";
import { KnowledgeBaseView } from "@/features/workspace/knowledge-base";
import { LaunchView } from "@/features/workspace/launch";
import { AcaraView } from "@/features/workspace/acara";
import { LeadsView } from "@/features/workspace/leads";
import { PengaturanView } from "@/features/workspace/pengaturan";
import { PenulisView } from "@/features/workspace/penulis";
import { PertanyaanView } from "@/features/workspace/pertanyaan";
import { StudioView } from "@/features/workspace/studio";
import { AsetView } from "@/features/workspace/aset";
import { BuatVideoView } from "@/features/workspace/buat-video";
import { KarakterView } from "@/features/workspace/karakter";
import { RisetView } from "@/features/workspace/riset";
import { TimView } from "@/features/workspace/tim";
import { TimProfilView } from "@/features/workspace/tim-profil";

/**
 * Pintu Pusat Kendali untuk fitur tenant: /admin/tenant/<id>/ruang/<fitur>. Merender modul yang sama dengan
 * dashboard klien (/t/<slug>/<fitur>), dengan ctx.base mengarah ke pintu ini. Fitur yang mati atau belum
 * dibuka untuk klien tetap bisa dibuka di sini supaya super-admin bisa menyiapkannya (lihat loadFeature).
 */
type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
const clip = (v: string | string[] | undefined) => one(v)?.slice(0, 200);

type Route = { segment: string; render: (ctx: WorkspaceCtx, sp: SP, rest: string[]) => React.ReactNode };

const ROUTES: Record<string, Route> = {
  "": { segment: "", render: (ctx) => <KantorView ctx={ctx} /> },
  approval: { segment: "approval", render: (ctx, sp) => <PersetujuanView ctx={ctx} searchParams={{ f: one(sp.f) }} /> },
  aturan: { segment: "aturan", render: (ctx, sp) => <AturanView ctx={ctx} searchParams={{ e: one(sp.e), ok: one(sp.ok) }} /> },
  "ide-konten": {
    segment: "ide-konten",
    render: (ctx, sp) => (
      <IdeKontenView ctx={ctx} sp={{
        v: one(sp.v), id: one(sp.id), q: one(sp.q), s: one(sp.s), objective: one(sp.objective),
        funnel: one(sp.funnel), angle: one(sp.angle), persona: one(sp.persona), format: one(sp.format),
      }} />
    ),
  },
  kanal: { segment: "kanal", render: (ctx, sp) => <KalenderView ctx={ctx} searchParams={{ d: one(sp.d), w: one(sp.w) }} /> },
  "kanal/antrean": { segment: "kanal/antrean", render: (ctx, sp) => <AntreanView ctx={ctx} searchParams={{ s: one(sp.s), p: one(sp.p) }} /> },
  "kanal/akun": { segment: "kanal/akun", render: (ctx, sp) => <AkunView ctx={ctx} searchParams={{ ig: clip(sp.ig), igok: clip(sp.igok) }} /> },
  "kanal/kinerja": { segment: "kanal/kinerja", render: (ctx) => <KinerjaView ctx={ctx} /> },
  kb: { segment: "kb", render: (ctx, sp) => <KnowledgeBaseView ctx={ctx} searchParams={{ e: one(sp.e) }} /> },
  launch: { segment: "launch", render: (ctx) => <LaunchView ctx={ctx} /> },
  "launch/acara": { segment: "launch", render: (ctx, sp) => <AcaraView ctx={ctx} searchParams={{ q: one(sp.q) }} /> },
  leads: { segment: "leads", render: (ctx, sp) => <LeadsView ctx={ctx} searchParams={{ s: one(sp.s) }} /> },
  pengaturan: { segment: "pengaturan", render: (ctx, sp) => <PengaturanView ctx={ctx} searchParams={{ e: one(sp.e), ok: one(sp.ok) }} /> },
  penulis: { segment: "penulis", render: (ctx) => <PenulisView ctx={ctx} /> },
  pertanyaan: { segment: "pertanyaan", render: (ctx) => <PertanyaanView ctx={ctx} /> },
  produksi: { segment: "produksi", render: (ctx, sp) => <StudioView ctx={ctx} searchParams={{ t: one(sp.t) }} /> },
  "produksi/aset": { segment: "produksi/aset", render: (ctx) => <AsetView ctx={ctx} /> },
  "produksi/buat": { segment: "produksi", render: (ctx, sp) => <BuatVideoView ctx={ctx} initialMode={one(sp.mode)} /> },
  "produksi/karakter": { segment: "produksi/karakter", render: (ctx) => <KarakterView ctx={ctx} /> },
  riset: { segment: "riset", render: (ctx) => <RisetView ctx={ctx} /> },
  tim: { segment: "tim", render: (ctx) => <TimView ctx={ctx} /> },
};

function resolve(path: string[]): { route: Route; rest: string[] } | null {
  const key = path.join("/");
  if (ROUTES[key]) return { route: ROUTES[key], rest: [] };
  // tim/<id> = profil satu karyawan.
  if (path.length === 2 && path[0] === "tim" && /^[a-z][a-z0-9_-]{1,39}$/.test(path[1])) {
    return { route: { segment: "tim", render: (ctx, _sp, rest) => <TimProfilView ctx={ctx} id={rest[0]} /> }, rest: [path[1]] };
  }
  return null;
}

export default async function PusatRuangPage({ params, searchParams }: {
  params: Promise<{ id: string; path?: string[] }>;
  searchParams: Promise<SP>;
}) {
  const { id, path = [] } = await params;
  const hit = resolve(path);
  if (!hit) notFound();
  const slug = await tenantSlugForAdmin(id);
  const ctx = await loadFeature(slug, hit.route.segment, "pusat");
  return hit.route.render(ctx, await searchParams, hit.rest);
}
