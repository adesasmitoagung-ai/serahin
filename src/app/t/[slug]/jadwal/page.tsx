import { ContentFlow } from "@/components/content-flow";
import { loadFeature } from "@/lib/workspace/context";
import { JadwalView } from "@/features/workspace/jadwal";

export default async function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ ig?: string; igok?: string }> }) {
  const ctx = await loadFeature((await params).slug, "jadwal");
  const sp = await searchParams;
  // Pesan dari login Instagram: teks pendek saja, bukan HTML.
  const clip = (v?: string) => (typeof v === "string" ? v.slice(0, 200) : undefined);
  return <><ContentFlow ctx={ctx} current="tayang" /><JadwalView ctx={ctx} searchParams={{ ig: clip(sp.ig), igok: clip(sp.igok) }} /></>;
}
