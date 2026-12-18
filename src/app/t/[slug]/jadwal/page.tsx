import { redirect } from "next/navigation";

/** Alamat lama: Jadwal tayang kini Kanal & Publikasi → Antrean tayang (sambungan Instagram di Akun terhubung). */
export default async function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ ig?: string; igok?: string }> }) {
  const { slug } = await params;
  const sp = await searchParams;
  const msg = Object.entries({ ig: sp.ig, igok: sp.igok }).filter(([, v]) => typeof v === "string") as [string, string][];
  redirect(msg.length ? `/t/${slug}/kanal/akun?${new URLSearchParams(msg.map(([k, v]) => [k, v.slice(0, 200)]))}` : `/t/${slug}/kanal/antrean`);
}
