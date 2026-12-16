// Pratinjau lokal: meniru endpoint Supabase yang dipakai app (rest, auth jwks/user, storage sign).
import http from "node:http";
import { readFileSync, existsSync, createReadStream } from "node:fs";
import { extname, join } from "node:path";
const DIR = process.argv[2];
const jwk = JSON.parse(readFileSync(`${DIR}/jwk.pub.json`, "utf8"));
const MIME = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".mp4": "video/mp4", ".mp3": "audio/mpeg" };
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
const send = (res, code, body) => { res.writeHead(code, { "content-type": "application/json", ...cors }); res.end(JSON.stringify(body)); };
const claims = (req) => { try { return JSON.parse(Buffer.from((req.headers.authorization || "").split(" ")[1].split(".")[1], "base64url")); } catch { return null; } };
const body = (req) => new Promise((r) => { let d = ""; req.on("data", (c) => (d += c)); req.on("end", () => { try { r(JSON.parse(d || "{}")); } catch { r({}); } }); });
http.createServer(async (req, res) => {
  const u = new URL(req.url, "http://x");
  if (req.method === "OPTIONS") { res.writeHead(204, cors); return res.end(); }
  if (u.pathname.startsWith("/rest/v1")) {
    const p = http.request({ host: "127.0.0.1", port: 54322, path: u.pathname.slice(8) + u.search, method: req.method, headers: { ...req.headers, host: "127.0.0.1:54322" } }, (r) => { res.writeHead(r.statusCode, { ...r.headers, ...cors }); r.pipe(res); });
    p.on("error", (e) => send(res, 502, { message: String(e) }));
    return req.pipe(p);
  }
  if (u.pathname === "/auth/v1/.well-known/jwks.json") return send(res, 200, { keys: [jwk] });
  if (u.pathname === "/auth/v1/user") { const c = claims(req); return c ? send(res, 200, { id: c.sub, email: c.email, aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {} }) : send(res, 401, { message: "no token" }); }
  if (u.pathname.startsWith("/auth/v1/")) return send(res, 200, {});
  let m;
  if ((m = u.pathname.match(/^\/storage\/v1\/object\/sign\/([^/]+)$/)) && req.method === "POST") {
    const b = await body(req); return send(res, 200, (b.paths || []).map((p) => ({ path: p, signedURL: `/object/sign/${m[1]}/${p}?token=preview`, error: null })));
  }
  if ((m = u.pathname.match(/^\/storage\/v1\/object\/sign\/([^/]+)\/(.+)$/))) {
    if (req.method === "POST") return send(res, 200, { signedURL: `/object/sign/${m[1]}/${m[2]}?token=preview` });
    const f = join(DIR, "storage", m[1], decodeURIComponent(m[2]));
    if (!existsSync(f)) return send(res, 404, { message: "not found" });
    res.writeHead(200, { "content-type": MIME[extname(f).toLowerCase()] || "application/octet-stream", ...cors }); return createReadStream(f).pipe(res);
  }
  if (u.pathname.startsWith("/storage/v1/")) return send(res, 200, []);
  send(res, 404, { message: "preview gateway: " + u.pathname });
}).listen(54321, "127.0.0.1", () => console.log("gateway on 54321"));
