import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { supabaseServer } from "@/lib/supabase/server";
import { brand } from "@/lib/brand";

async function sendLink(formData: FormData) {
  "use server";
  const email = String(formData.get("email") ?? "").trim();
  const origin = (await headers()).get("origin") ?? process.env.APP_URL ?? "";
  const supabase = await supabaseServer();
  const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: `${origin}/auth/callback` } });
  redirect(error ? `/login?e=${encodeURIComponent(error.message)}` : "/login?sent=1");
}

export default async function Login({ searchParams }: { searchParams: Promise<{ sent?: string; e?: string }> }) {
  const sp = await searchParams;
  return (
    <main className="mx-auto mt-24 max-w-sm rounded-xl border border-neutral-200 bg-white p-6">
      <h1 className="text-lg font-semibold">Masuk ke {brand.name}</h1>
      {sp.sent ? (
        <p className="mt-4 text-sm text-neutral-600">Link masuk sudah dikirim. Cek email Anda.</p>
      ) : (
        <form action={sendLink} className="mt-4 space-y-3">
          <input name="email" type="email" required placeholder="email@domain.com" className="input" />
          <button className="btn w-full">Kirim link masuk</button>
          {sp.e && <p className="text-sm text-red-600">{sp.e}</p>}
        </form>
      )}
    </main>
  );
}
