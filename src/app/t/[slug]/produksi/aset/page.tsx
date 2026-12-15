import { loadFeature } from "@/lib/workspace/context";
import { AsetView } from "@/features/workspace/aset";

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const ctx = await loadFeature((await params).slug, "produksi/aset");
  return <AsetView ctx={ctx} />;
}
