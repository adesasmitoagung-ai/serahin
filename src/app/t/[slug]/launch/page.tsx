import { loadFeature } from "@/lib/workspace/context";
import { LaunchView } from "@/features/workspace/launch";

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const ctx = await loadFeature((await params).slug, "launch");
  return <LaunchView ctx={ctx} />;
}
