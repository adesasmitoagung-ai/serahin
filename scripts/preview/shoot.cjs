/* eslint-disable @typescript-eslint/no-require-imports -- skrip Node CommonJS untuk pratinjau lokal */
// node shoot.cjs <dir> <outdir> <width> path1 path2 ...
const { chromium } = require("playwright");
const fs = require("fs");
const [dir, out, width, ...paths] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: Number(width), height: 900 }, deviceScaleFactor: Number(process.env.DSF || 1) });
  await ctx.addCookies([{ name: "sb-127-auth-token", value: fs.readFileSync(`${dir}/cookie.txt`, "utf8"), domain: "localhost", path: "/" }]);
  const p = await ctx.newPage();
  const errs = [];
  p.on("console", (m) => m.type() === "error" && errs.push(m.text().slice(0, 200)));
  for (const path of paths) {
    await p.goto(`http://localhost:3000${path}`, { waitUntil: "networkidle", timeout: 120000 });
    const name = (path.replace(/\/t\/kopi-senja\/?/, "") || "beranda").replace(/[/?=&]/g, "_");
    await p.screenshot({ path: `${out}/${name}-${width}.png`, fullPage: true });
    console.log(path, "->", p.url(), (await p.title()));
  }
  if (errs.length) console.log("console errors:", [...new Set(errs)].slice(0, 5));
  await b.close();
})();
