import { ContentFlow } from "@/components/content-flow";
import { loadFeature } from "@/lib/workspace/context";
import { IdeKontenView } from "@/features/workspace/ide-konten";

type SP = { v?: string; id?: string; q?: string; s?: string; objective?: string; funnel?: string; angle?: string; persona?: string; format?: string };

export default async function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<SP> }) {
  const ctx = await loadFeature((await params).slug, "ide-konten");
  return <><ContentFlow ctx={ctx} current="ide" /><IdeKontenView ctx={ctx} sp={await searchParams} /></>;
}
