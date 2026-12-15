import { loadFeature } from "@/lib/workspace/context";
import { BuatVideoView } from "@/features/workspace/buat-video";

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const ctx = await loadFeature((await params).slug, "produksi");
  return <BuatVideoView ctx={ctx} />;
}
