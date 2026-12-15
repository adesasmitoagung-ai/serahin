import { loadFeature } from "@/lib/workspace/context";
import { PersetujuanView } from "@/features/workspace/persetujuan";

export default async function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ f?: string }> }) {
  const ctx = await loadFeature((await params).slug, "approval");
  return <PersetujuanView ctx={ctx} searchParams={await searchParams} />;
}
