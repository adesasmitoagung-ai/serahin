import { loadFeature } from "@/lib/workspace/context";
import { LeadsView } from "@/features/workspace/leads";

export default async function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ s?: string }> }) {
  const ctx = await loadFeature((await params).slug, "leads");
  return <LeadsView ctx={ctx} searchParams={await searchParams} />;
}
