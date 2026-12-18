import { ContentFlow } from "@/components/content-flow";
import { loadFeature } from "@/lib/workspace/context";
import { PersetujuanView } from "@/features/workspace/persetujuan";

export default async function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ f?: string }> }) {
  const ctx = await loadFeature((await params).slug, "approval");
  return <><ContentFlow ctx={ctx} current="setuju" /><PersetujuanView ctx={ctx} searchParams={await searchParams} /></>;
}
