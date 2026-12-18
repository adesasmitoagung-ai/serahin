/**
 * Status kemampuan karyawan untuk satu tenant, dihitung dari data nyata (tanpa simulasi).
 * Murni fungsi (tanpa server-only) supaya bisa dipakai di halaman server dan komponen klien.
 */
import { capabilitiesOf, type Capability, type CapabilityNeed } from "./catalog";

/** siap = bisa dipakai; data = butuh data dari tenant; gangguan = job terakhir gagal; terkunci = belum direkrut; segera = belum dibangun. */
export type CapabilityState = "siap" | "data" | "gangguan" | "terkunci" | "segera";

export type TenantCapabilityFacts = {
  /** id karyawan yang aktif (trial/active) di tenant; null = belum bisa dibaca, anggap semua aktif. */
  hired: ReadonlySet<string> | null;
  kbDocs: number;
  researchEnabled: boolean;
  contacts: number;
  signals: number;
  approved: number;
  avatarReady: boolean;
  channels: number;
  /** status job terbaru per kind (urutan terbaru lebih dulu sudah diambil). */
  lastJob: Record<string, string>;
};

export type CapabilityVM = Capability & { state: CapabilityState; hint?: string; hintRoute?: string };

const NEED: Record<CapabilityNeed, { ok: (f: TenantCapabilityFacts) => boolean; hint: string; route?: string }> = {
  kb: { ok: (f) => f.kbDocs > 0, hint: "Unggah dokumen bisnis dulu", route: "kb" },
  research: { ok: (f) => f.researchEnabled, hint: "Riset otomatis belum diaktifkan tim serahin" },
  contacts: { ok: (f) => f.contacts > 0, hint: "Tambahkan calon pembeli atau chat pertama", route: "leads" },
  signals: { ok: (f) => f.signals > 0, hint: "Butuh topik dari tim riset (Laras, Bima, Nadia)", route: "riset" },
  approved: { ok: (f) => f.approved > 0, hint: "Butuh naskah yang sudah Anda setujui", route: "approval" },
  avatar: { ok: (f) => f.avatarReady, hint: "Butuh satu video rekaman wajah & suara Anda", route: "pengaturan" },
  channels: { ok: (f) => f.channels > 0, hint: "Hubungkan akun Instagram di Kanal & Publikasi → Akun terhubung", route: "kanal/akun" },
};

export function capabilityState(employeeId: string, cap: Capability, f: TenantCapabilityFacts): CapabilityVM {
  if (cap.status === "soon") return { ...cap, state: "segera" };
  if (f.hired && !f.hired.has(employeeId)) return { ...cap, state: "terkunci", hint: "Rekrut karyawan ini untuk memakai kemampuan ini" };
  const missing = (cap.needs ?? []).map((n) => NEED[n]).find((n) => !n.ok(f));
  if (missing) return { ...cap, state: "data", hint: missing.hint, hintRoute: missing.route };
  if (cap.job && f.lastJob[cap.job] === "failed") return { ...cap, state: "gangguan", hint: "Tugas terakhir gagal, operator kami sedang mengecek" };
  return { ...cap, state: "siap" };
}

export function capabilitiesFor(employeeId: string, f: TenantCapabilityFacts): CapabilityVM[] {
  return capabilitiesOf(employeeId).map((c) => capabilityState(employeeId, c, f));
}

export const STATE_LABEL: Record<CapabilityState, string> = {
  siap: "Siap", data: "Butuh data", gangguan: "Gangguan", terkunci: "Terkunci", segera: "Segera",
};
export const STATE_ICON: Record<CapabilityState, string> = {
  siap: "✓", data: "!", gangguan: "×", terkunci: "🔒", segera: "…",
};
export const STATE_CLASS: Record<CapabilityState, string> = {
  siap: "border-emerald-200 bg-emerald-50 text-emerald-800",
  data: "border-amber-200 bg-amber-50 text-amber-800",
  gangguan: "border-red-200 bg-red-50 text-red-700",
  terkunci: "border-neutral-200 bg-neutral-50 text-neutral-500",
  segera: "border-neutral-200 bg-white text-neutral-400",
};

/** Urutan tampil chip ringkas: yang bisa dipakai lebih dulu. */
const ORDER: CapabilityState[] = ["siap", "gangguan", "data", "terkunci", "segera"];
export const byUsefulness = (a: CapabilityVM, b: CapabilityVM) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state);
