import { loadFeature } from "@/lib/workspace/context";
import { PengaturanView } from "@/features/workspace/pengaturan";

export default async function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ e?: string; ok?: string }> }) {
  const ctx = await loadFeature((await params).slug, "pengaturan");
  return <PengaturanView ctx={ctx} searchParams={await searchParams} />;
}
