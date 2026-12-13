import { redirect } from "next/navigation";
import { isPlatformAdmin } from "@/lib/admin/auth";

/** Only the serahin team creates tenants, from Pusat Kendali; old links land in the right place. */
export default async function Onboarding() {
  redirect((await isPlatformAdmin()) ? "/admin/tenant/baru" : "/");
}
