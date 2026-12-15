import { loadFeature } from "@/lib/workspace/context";
import { StudioView } from "@/features/workspace/studio";

export default async function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ t?: string }> }) {
  const ctx = await loadFeature((await params).slug, "produksi");
  return <StudioView ctx={ctx} searchParams={await searchParams} />;
}
