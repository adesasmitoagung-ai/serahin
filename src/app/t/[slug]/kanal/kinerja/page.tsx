import { loadFeature } from "@/lib/workspace/context";
import { KinerjaView } from "@/features/workspace/kanal-kinerja";

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const ctx = await loadFeature((await params).slug, "kanal/kinerja");
  return <KinerjaView ctx={ctx} />;
}
