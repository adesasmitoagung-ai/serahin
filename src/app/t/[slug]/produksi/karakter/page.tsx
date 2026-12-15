import { loadFeature } from "@/lib/workspace/context";
import { KarakterView } from "@/features/workspace/karakter";

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const ctx = await loadFeature((await params).slug, "produksi/karakter");
  return <KarakterView ctx={ctx} />;
}
