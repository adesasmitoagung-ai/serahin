import { loadFeature } from "@/lib/workspace/context";
import { RencanaView } from "@/features/workspace/rencana";

export default async function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ d?: string }> }) {
  const ctx = await loadFeature((await params).slug, "rencana");
  return <RencanaView ctx={ctx} searchParams={await searchParams} />;
}
