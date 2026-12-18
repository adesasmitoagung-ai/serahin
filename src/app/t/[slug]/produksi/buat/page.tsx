import { ContentFlow } from "@/components/content-flow";
import { loadFeature } from "@/lib/workspace/context";
import { BuatVideoView } from "@/features/workspace/buat-video";

export default async function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ mode?: string; brief?: string; duration?: string }> }) {
  const ctx = await loadFeature((await params).slug, "produksi");
  const sp = await searchParams;
  return <><ContentFlow ctx={ctx} current="studio" /><BuatVideoView ctx={ctx} initialMode={sp.mode} initialBrief={sp.brief?.slice(0, 600)} initialDuration={Number(sp.duration) || undefined} /></>;
}
