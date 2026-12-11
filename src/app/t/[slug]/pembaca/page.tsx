import { redirect } from "next/navigation";

/** Old menu "Pembaca & penjualan" is now "Leads & Closing". Keep old links working. */
export default async function OldPembaca({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ s?: string }> }) {
  const { slug } = await params;
  const { s } = await searchParams;
  redirect(`/t/${slug}/leads${s ? `?s=${encodeURIComponent(s)}` : ""}`);
}
