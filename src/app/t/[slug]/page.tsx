import { loadFeature } from "@/lib/workspace/context";
import { KantorView } from "@/features/workspace/kantor";

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const ctx = await loadFeature((await params).slug, "");
  return <KantorView ctx={ctx} />;
}
