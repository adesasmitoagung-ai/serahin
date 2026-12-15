import { loadFeature } from "@/lib/workspace/context";
import { AcaraView } from "@/features/workspace/acara";

export default async function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ q?: string }> }) {
  const ctx = await loadFeature((await params).slug, "launch");
  return <AcaraView ctx={ctx} searchParams={await searchParams} />;
}
