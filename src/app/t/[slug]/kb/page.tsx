import { loadFeature } from "@/lib/workspace/context";
import { KnowledgeBaseView } from "@/features/workspace/knowledge-base";

export default async function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ e?: string }> }) {
  const ctx = await loadFeature((await params).slug, "kb");
  return <KnowledgeBaseView ctx={ctx} searchParams={await searchParams} />;
}
