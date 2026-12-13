/**
 * Recognise a video link and normalise it. Pure (no server-only) so the admin form can validate too.
 * Only public post links are accepted: profiles, playlists and search pages are refused up front.
 */
export type VideoPlatform = "youtube" | "tiktok" | "instagram";

export type DetectedVideo = { platform: VideoPlatform; url: string; id: string | null };

export function detectVideo(raw: string): DetectedVideo | null {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  const host = u.hostname.toLowerCase().replace(/^(www\.|m\.)/, "");
  const path = u.pathname.replace(/\/+$/, "");

  if (host === "youtu.be") {
    const id = path.slice(1).split("/")[0];
    return /^[\w-]{11}$/.test(id) ? { platform: "youtube", url: `https://www.youtube.com/watch?v=${id}`, id } : null;
  }
  if (host === "youtube.com" || host === "music.youtube.com") {
    const v = u.searchParams.get("v");
    if (path === "/watch" && v && /^[\w-]{11}$/.test(v)) return { platform: "youtube", url: `https://www.youtube.com/watch?v=${v}`, id: v };
    const m = path.match(/^\/(shorts|live|embed)\/([\w-]{11})$/);
    if (m) return { platform: "youtube", url: `https://www.youtube.com/watch?v=${m[2]}`, id: m[2] };
    return null;
  }
  if (host === "tiktok.com" || host.endsWith(".tiktok.com")) {
    const m = path.match(/^\/@[\w.-]+\/(video|photo)\/(\d+)$/);
    if (m && m[1] === "video") return { platform: "tiktok", url: `https://www.tiktok.com${path}`, id: m[2] };
    // Short share links (vt.tiktok.com/xxxx, tiktok.com/t/xxxx) are resolved by the scraper.
    if (host === "vt.tiktok.com" || host === "vm.tiktok.com" || /^\/t\/[\w-]+$/.test(path)) return { platform: "tiktok", url: `https://${host}${path}`, id: null };
    return null;
  }
  if (host === "instagram.com") {
    const m = path.match(/^(?:\/[\w.]+)?\/(reel|reels|p|tv)\/([\w-]+)$/);
    if (m) {
      const kind = m[1] === "reels" ? "reel" : m[1];
      return { platform: "instagram", url: `https://www.instagram.com/${kind}/${m[2]}/`, id: m[2] };
    }
    return null;
  }
  return null;
}
