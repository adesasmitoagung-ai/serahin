import { redirect } from "next/navigation";

/** Old URL of "Penulis & PR". */
export default async function MediaRedirect({ params }: { params: Promise<{ slug: string }> }) {
  redirect(`/t/${(await params).slug}/penulis`);
}
