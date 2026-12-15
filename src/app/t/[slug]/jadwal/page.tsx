import { loadFeature } from "@/lib/workspace/context";
import { JadwalView } from "@/features/workspace/jadwal";

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const ctx = await loadFeature((await params).slug, "jadwal");
  return <JadwalView ctx={ctx} />;
}
