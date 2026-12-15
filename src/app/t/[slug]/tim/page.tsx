import { loadFeature } from "@/lib/workspace/context";
import { TimView } from "@/features/workspace/tim";

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const ctx = await loadFeature((await params).slug, "tim");
  return <TimView ctx={ctx} />;
}
