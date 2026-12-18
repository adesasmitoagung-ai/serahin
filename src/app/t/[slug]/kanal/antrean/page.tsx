import { ContentFlow } from "@/components/content-flow";
import { loadFeature } from "@/lib/workspace/context";
import { AntreanView } from "@/features/workspace/kanal-antrean";

export default async function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ s?: string; p?: string }> }) {
  const ctx = await loadFeature((await params).slug, "kanal/antrean");
  const sp = await searchParams;
  const one = (v?: string) => (typeof v === "string" ? v.slice(0, 20) : undefined);
  return <><ContentFlow ctx={ctx} current="tayang" /><AntreanView ctx={ctx} searchParams={{ s: one(sp.s), p: one(sp.p) }} /></>;
}
