/**
 * Turn a script into image-model prompts. The scriptwriter may supply `image_prompts`; otherwise
 * we build one per slide (carousel/story) or one for a single image from the brief.
 * Text inside the image is kept short and in the content's language; brand colours come from config.
 */
export type VisualBrand = { name: string; primary?: string; accent?: string; ground?: string };
type ScriptLike = { hook?: string; slides?: string[]; visual_brief?: string; on_screen_text?: string[]; image_prompts?: string[] };

export function visualPrompts(format: string, s: ScriptLike, brand: VisualBrand): string[] {
  const style = [
    `Brand palette: primary ${brand.primary ?? "#c2186f"}, accent ${brand.accent ?? "#ffd23f"}, background ${brand.ground ?? "#fbf7f2"}.`,
    "Clean modern Instagram design, generous margins, bold readable typography, high contrast, no watermark, no logos of other brands, no real celebrity faces.",
    "All text in the image must be spelled exactly as given, in Indonesian.",
  ].join(" ");
  const given = (s.image_prompts ?? []).filter((p) => p && p.trim());
  if (given.length) return given.slice(0, 10).map((p) => `${p}\n\n${style}`);
  if (format === "carousel" || format === "story") {
    const slides = (s.slides?.length ? s.slides : s.on_screen_text ?? []).slice(0, 10);
    const list = slides.length ? slides : [s.hook ?? ""];
    return list.map((text, i) => [
      format === "story" ? "Vertical Instagram Story frame (9:16)." : `Instagram carousel slide ${i + 1} of ${list.length} (4:5).`,
      i === 0 ? "This is the cover slide: big headline that stops the scroll." : "",
      `Text on the slide: "${text.slice(0, 220)}"`,
      s.visual_brief ? `Visual direction: ${s.visual_brief.slice(0, 400)}` : "",
      style,
    ].filter(Boolean).join("\n"));
  }
  return [[
    "Single Instagram feed post (4:5).",
    `Headline text on the image: "${(s.hook ?? "").slice(0, 160)}"`,
    s.visual_brief ? `Visual direction: ${s.visual_brief.slice(0, 500)}` : "",
    style,
  ].filter(Boolean).join("\n")];
}

/** Ukuran Video AI per konten: 9:16 (HP, bawaan) atau 16:9 (layar lebar, mis. layar acara). Disimpan di `script.aspect`. */
export type VideoAspect = "9:16" | "16:9";
export const videoAspect = (s: { aspect?: unknown } | null | undefined): VideoAspect => (s?.aspect === "16:9" ? "16:9" : "9:16");
export const aspectFor = (format: string) => (format === "story" ? "9:16" : "4:5") as "9:16" | "4:5";
export const VISUAL_FORMATS = ["image", "carousel", "story"];
