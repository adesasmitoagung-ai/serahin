/** Per-tenant workspace theme. Light, calm ground (white/cream) + one brand colour as accent. */
export type Branding = {
  preset?: string;
  primary?: string;
  accent?: string;
  ground?: string;
  display_name?: string;
  author_photo_path?: string;
  author_photo_url?: string;
  launch_date?: string | null;
  launch_label?: string;
  /** jenis bisnis untuk kosakata dashboard (lib/workspace/vocab): "umum" | "buku" */
  business?: string;
  /** Nama produk fisik tenant di Racik Video, menggantikan "Barang" (mis. "Karangan bunga"). */
  product_label?: string;
};

export const PRESETS = [
  { id: "book", name: "Magenta & cream", primary: "#c2186f", accent: "#d99a00", ground: "#fbf7f2" },
  { id: "rose", name: "Magenta & putih", primary: "#b0125f", accent: "#e0559b", ground: "#ffffff" },
  { id: "teal", name: "serahin teal", primary: "#0f766e", accent: "#d99a00", ground: "#f7faf9" },
  { id: "ink", name: "Hitam elegan", primary: "#2b2529", accent: "#c2186f", ground: "#faf8f6" },
] as const;

const HEX = /^#[0-9a-f]{6}$/i;
export const isHex = (v: unknown): v is string => typeof v === "string" && HEX.test(v);

export function mix(a: string, b: string, t: number) {
  const p = (h: string, i: number) => parseInt(h.slice(i, i + 2), 16);
  return "#" + [1, 3, 5].map((i) => Math.round(p(a, i) + (p(b, i) - p(a, i)) * t).toString(16).padStart(2, "0")).join("");
}

/** CSS custom properties for a tenant. Values are validated hex, so safe to inline. */
export function themeVars(b: Branding | null | undefined): Record<string, string> {
  const base = PRESETS.find((p) => p.id === b?.preset) ?? PRESETS[0];
  const primary = isHex(b?.primary) ? b!.primary! : base.primary;
  const accent = isHex(b?.accent) ? b!.accent! : base.accent;
  const ground = isHex(b?.ground) ? b!.ground! : base.ground;
  return {
    "--brand": primary,
    "--brand-ink": mix(primary, "#000000", 0.35),
    "--brand-soft": mix(primary, "#ffffff", 0.9),
    "--brand-line": mix(primary, "#ffffff", 0.75),
    "--accent": accent,
    "--ground": ground,
    "--ground-2": mix(ground, primary, 0.04),
  };
}
