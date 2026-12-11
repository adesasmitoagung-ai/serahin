import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";

async function create(formData: FormData) {
  "use server";
  const supabase = await supabaseServer();
  const name = String(formData.get("name") ?? "").trim();
  const slug = String(formData.get("slug") ?? "").trim().toLowerCase();
  const prefix = String(formData.get("prefix") ?? "TK").trim().toUpperCase();
  const { error } = await supabase.rpc("create_tenant", { p_name: name, p_slug: slug, p_code_prefix: prefix });
  if (error) redirect(`/onboarding?e=${encodeURIComponent(error.message)}`);
  redirect(`/t/${slug}/pengaturan`);
}

export default async function Onboarding({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  const { e } = await searchParams;
  return (
    <main className="mx-auto mt-16 max-w-md rounded-xl border border-neutral-200 bg-white p-6">
      <h1 className="text-lg font-semibold">Tenant baru</h1>
      <form action={create} className="mt-4 space-y-3">
        <label className="label">Nama klien<input name="name" required className="input" placeholder="Fight For It" /></label>
        <label className="label">Slug URL<input name="slug" required pattern="[a-z0-9-]{3,40}" className="input" placeholder="fight-for-it" /></label>
        <label className="label">Prefix kode atribusi<input name="prefix" required pattern="[A-Za-z0-9]{2,5}" className="input" placeholder="FFI" /></label>
        <button className="btn w-full">Buat</button>
        {e && <p className="text-sm text-red-600">{e}</p>}
      </form>
    </main>
  );
}
