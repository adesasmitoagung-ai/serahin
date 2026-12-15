import { loadFeature } from "@/lib/workspace/context";
import { TimProfilView } from "@/features/workspace/tim-profil";

export default async function Page({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const ctx = await loadFeature(slug, "tim");
  return <TimProfilView ctx={ctx} id={id} />;
}
