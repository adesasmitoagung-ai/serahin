import { loadFeature } from "@/lib/workspace/context";
import { AkunView } from "@/features/workspace/kanal-akun";

export default async function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ ig?: string; igok?: string }> }) {
  const ctx = await loadFeature((await params).slug, "kanal/akun");
  const sp = await searchParams;
  // Pesan dari login Instagram: teks pendek saja, bukan HTML.
  const clip = (v?: string) => (typeof v === "string" ? v.slice(0, 200) : undefined);
  return <AkunView ctx={ctx} searchParams={{ ig: clip(sp.ig), igok: clip(sp.igok) }} />;
}
