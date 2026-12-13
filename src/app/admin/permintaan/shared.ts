export type RequestStatus = "baru" | "dikerjakan" | "selesai" | "ditolak";
export type RequestRow = {
  id: string; created_at: string; updated_at: string; area: string; kind: "tata_letak" | "fitur" | "perbaikan" | "lainnya";
  priority: "rendah" | "normal" | "tinggi"; title: string; body: string; page_url: string | null;
  screenshot_path: string | null; status: RequestStatus; response: string | null;
};

export const REQUEST_STATUS: Record<RequestStatus, { label: string; tone: "teal" | "amber" | "gray" | "red" | "blue" }> = {
  baru: { label: "Baru", tone: "blue" },
  dikerjakan: { label: "Sedang dikerjakan", tone: "amber" },
  selesai: { label: "Selesai", tone: "teal" },
  ditolak: { label: "Tidak dilanjutkan", tone: "gray" },
};
export const REQUEST_KIND: Record<RequestRow["kind"], string> = {
  tata_letak: "Tampilan / tata letak", fitur: "Fitur baru", perbaikan: "Perbaikan", lainnya: "Lainnya",
};
