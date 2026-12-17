import { loadFeature } from "@/lib/workspace/context";
import { InstagramView } from "@/features/workspace/instagram";

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const ctx = await loadFeature((await params).slug, "instagram");
  return <InstagramView ctx={ctx} />;
}
