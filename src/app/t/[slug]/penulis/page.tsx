import { loadFeature } from "@/lib/workspace/context";
import { PenulisView } from "@/features/workspace/penulis";

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const ctx = await loadFeature((await params).slug, "penulis");
  return <PenulisView ctx={ctx} />;
}
