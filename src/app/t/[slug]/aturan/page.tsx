import { loadFeature } from "@/lib/workspace/context";
import { AturanView } from "@/features/workspace/aturan";

export default async function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ e?: string; ok?: string }> }) {
  const ctx = await loadFeature((await params).slug, "aturan");
  return <AturanView ctx={ctx} searchParams={await searchParams} />;
}
