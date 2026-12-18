import { redirect } from "next/navigation";

/** Alamat lama: Rencana harian kini bagian dari Kanal & Publikasi → Kalender. */
export default async function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ d?: string }> }) {
  const { slug } = await params;
  const { d } = await searchParams;
  redirect(`/t/${slug}/kanal${typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) ? `?d=${d}` : ""}`);
}
