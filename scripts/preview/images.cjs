/* eslint-disable @typescript-eslint/no-require-imports -- skrip Node CommonJS untuk pratinjau lokal */
const { chromium } = require("playwright");
const dir = process.argv[2];
const shots = [
  ["library/botol.png", 800, 1000, "#3b2418", "#c98b4f", "Kopi Senja", "Cold brew 250 ml", "bottle"],
  ["library/gelas.png", 800, 1000, "#1f3b2d", "#e9c46a", "Es kopi susu", "Gula aren", "glass"],
  ["library/kedai.png", 1000, 800, "#2b2d42", "#ef8354", "Kedai Senja", "Jl. Melati 12", "shop"],
  ["library/logo.png", 800, 800, "#fff7ed", "#9a3412", "KS", "", "logo"],
  ["library/model1.png", 800, 1000, "#e7d3c1", "#6d4c41", "Model AI", "Raka", "face"],
  ["library/model2.png", 800, 1000, "#d9e4dd", "#386641", "Model AI", "Sari", "face"],
  ["library/ref1.png", 800, 1000, "#f4e1c1", "#7f5539", "Botol di meja kayu", "dari referensi", "bottle"],
  ["media/s1.png", 720, 1280, "#3b2418", "#c98b4f", "Pagi kamu butuh ini", "scene 1", "bottle"],
  ["media/s2.png", 720, 1280, "#1f3b2d", "#e9c46a", "Diseduh 18 jam", "scene 2", "glass"],
  ["media/s3.png", 720, 1280, "#2b2d42", "#ef8354", "Ambil di kedai", "scene 3", "shop"],
  ["media/s4.png", 720, 1280, "#4a1d3f", "#f4a259", "Pesan via WhatsApp", "scene 4", "bottle"],
];
const art = (k, a) => ({
  bottle: `<div style="width:34%;height:58%;margin:auto;border-radius:40px 40px 24px 24px;background:linear-gradient(160deg,${a},#00000055);box-shadow:0 30px 60px #0006;position:relative"><div style="position:absolute;top:-14%;left:30%;width:40%;height:16%;background:#222;border-radius:10px"></div><div style="position:absolute;top:38%;left:8%;right:8%;height:26%;background:#fff;border-radius:8px"></div></div>`,
  glass: `<div style="width:42%;height:52%;margin:auto;border-radius:12px 12px 60px 60px;background:linear-gradient(#f5ebe0 0 30%,${a} 30% 70%,#6f4518 70%);box-shadow:0 30px 60px #0006"></div>`,
  shop: `<div style="width:70%;height:50%;margin:auto;background:${a};border-radius:16px;box-shadow:0 30px 60px #0006;position:relative"><div style="position:absolute;top:-18%;left:-6%;right:-6%;height:24%;background:repeating-linear-gradient(90deg,#fff 0 40px,${a} 40px 80px);border-radius:10px"></div></div>`,
  logo: `<div style="width:60%;height:60%;margin:auto;border-radius:50%;background:${a};display:grid;place-items:center;color:#fff;font:800 140px sans-serif">KS</div>`,
  face: `<div style="width:56%;height:60%;margin:auto;position:relative"><div style="position:absolute;left:18%;right:18%;top:0;height:62%;border-radius:50%;background:${a}"></div><div style="position:absolute;left:0;right:0;bottom:0;height:42%;border-radius:50% 50% 0 0;background:${a}cc"></div></div>`,
}[k]);
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  for (const [f, w, h, bg, a, t1, t2, k] of shots) {
    await p.setViewportSize({ width: w, height: h });
    await p.setContent(`<body style="margin:0;width:${w}px;height:${h}px;background:radial-gradient(circle at 30% 20%,${a}55,${bg} 70%);display:flex;flex-direction:column;justify-content:center;font-family:sans-serif;color:#fff">${art(k, a)}${k === "logo" ? "" : `<div style="text-align:center;padding:4% 6%"><div style="font:800 ${Math.round(w / 14)}px sans-serif">${t1}</div><div style="opacity:.8;font-size:${Math.round(w / 28)}px">${t2}</div></div>`}</body>`);
    await p.screenshot({ path: `${dir}/${f}` });
  }
  await b.close();
})();
