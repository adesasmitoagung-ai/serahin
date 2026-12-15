import { loadFeature } from "@/lib/workspace/context";
import { BuatVideoView } from "@/features/workspace/buat-video";

export default async function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ mode?: string }> }) {
  const ctx = await loadFeature((await params).slug, "produksi");
  return <BuatVideoView ctx={ctx} initialMode={(await searchParams).mode} />;
}
