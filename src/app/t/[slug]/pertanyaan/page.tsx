import { loadFeature } from "@/lib/workspace/context";
import { PertanyaanView } from "@/features/workspace/pertanyaan";

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const ctx = await loadFeature((await params).slug, "pertanyaan");
  return <PertanyaanView ctx={ctx} />;
}
