import { redirect } from "next/navigation";

/** Old address of the Integrasi & API Key page (bookmarks, earlier links). */
export default function OldProviderPage() {
  redirect("/admin/integrasi");
}
