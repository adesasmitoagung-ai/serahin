import { loadFeature } from "@/lib/workspace/context";
import { KalenderView } from "@/features/workspace/kanal-kalender";

export default async function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ d?: string; w?: string }> }) {
  const ctx = await loadFeature((await params).slug, "kanal");
  return <KalenderView ctx={ctx} searchParams={await searchParams} />;
}
