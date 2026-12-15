import { loadFeature } from "@/lib/workspace/context";
import { RisetView } from "@/features/workspace/riset";

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const ctx = await loadFeature((await params).slug, "riset");
  return <RisetView ctx={ctx} />;
}
