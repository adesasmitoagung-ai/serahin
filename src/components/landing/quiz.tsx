"use client";

import { useState } from "react";
import { PATH_TEAMS, PROBLEMS, PRODUCT_CATEGORIES, byId, waLink, type Path } from "./data";
import { Avatar } from "./office";

const PATHS: { id: Path; title: string; desc: string }[] = [
  { id: "fisik", title: "Saya jual produk fisik", desc: "Skincare, fashion, makanan, alat kesehatan, dan lainnya." },
  { id: "digital", title: "Saya punya produk digital", desc: "E-course, e-book, kelas, template, membership, jasa online." },
  { id: "baru", title: "Saya belum punya produk", desc: "Tim AI ikut membuat, memposting, menjual, dan menganalisa." },
];

const STEPS = ["Jenis bisnis", "Detail", "Masalah terbesar", "Rekomendasi"];

export function Quiz() {
  const [step, setStep] = useState(0);
  const [path, setPath] = useState<Path | null>(null);
  const [category, setCategory] = useState("");
  const [niche, setNiche] = useState("");
  const [product, setProduct] = useState("");
  const [problems, setProblems] = useState<string[]>([]);

  const detailReady =
    path === "fisik" ? category !== "" : path === "digital" ? niche.trim() !== "" && product.trim() !== "" : true;

  const team = (() => {
    if (!path) return [];
    const adds = problems.flatMap((p) => PROBLEMS.find((x) => x.id === p)?.adds ?? []);
    const ids = [...new Set([...adds, ...PATH_TEAMS[path].team])].slice(0, 5);
    return ids.map((id) => byId(id)!).filter(Boolean);
  })();

  const toggleProblem = (id: string) =>
    setProblems((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));

  const summary = () => {
    const lines = [
      "Halo serahin.ai, saya sudah isi kuis kebutuhan tim AI.",
      `Jenis bisnis: ${path ? PATH_TEAMS[path].title : "-"}`,
      path === "fisik" ? `Kategori: ${category}` : "",
      path === "digital" ? `Niche: ${niche} | Produk: ${product}` : "",
      path === "baru" && niche.trim() ? `Minat/niche: ${niche}` : "",
      problems.length ? `Masalah: ${problems.map((p) => PROBLEMS.find((x) => x.id === p)?.label).join(", ")}` : "",
      `Rekomendasi tim: ${team.map((m) => m.name).join(", ")}`,
      "Saya mau konsultasi gratis.",
    ];
    return lines.filter(Boolean).join("\n");
  };

  const reset = () => { setStep(0); setPath(null); setCategory(""); setNiche(""); setProduct(""); setProblems([]); };

  return (
    <div className="panel">
      <div className="stepper" aria-label="Langkah kuis">
        {STEPS.map((s, n) => <span key={s} className={n === step ? "on" : ""}>{n + 1}. {s}</span>)}
      </div>

      {step === 0 && (
        <div>
          <h3>Bisnis Anda yang mana?</h3>
          <div className="choices">
            {PATHS.map((p) => (
              <button key={p.id} type="button" className="choice" aria-pressed={path === p.id}
                onClick={() => { setPath(p.id); setStep(1); }}>
                <b>{p.title}</b><span>{p.desc}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {step === 1 && path === "fisik" && (
        <div>
          <h3>Kategori produk Anda</h3>
          <div className="chips">
            {PRODUCT_CATEGORIES.map((c) => (
              <button key={c} type="button" className="chip" aria-pressed={category === c} onClick={() => setCategory(c)}>{c}</button>
            ))}
          </div>
        </div>
      )}

      {step === 1 && path === "digital" && (
        <div>
          <h3>Ceritakan produk digital Anda</h3>
          <div className="fields">
            <div className="field">
              <label htmlFor="q-niche">Niche</label>
              <input id="q-niche" value={niche} onChange={(e) => setNiche(e.target.value)} placeholder="contoh: parenting, bisnis online, desain" />
            </div>
            <div className="field">
              <label htmlFor="q-product">Produk</label>
              <input id="q-product" value={product} onChange={(e) => setProduct(e.target.value)} placeholder="contoh: e-course, e-book, kelas zoom" />
            </div>
          </div>
        </div>
      )}

      {step === 1 && path === "baru" && (
        <div>
          <h3>Tim AI yang membuat, memposting, menjual, dan menganalisa</h3>
          <p className="mute">Anda tidak perlu punya produk dulu. Tim AI membantu riset niche, menyiapkan produk, membuat konten, menjual, lalu membaca hasilnya. Ada minat atau keahlian yang mau dijadikan bisnis? (boleh kosong)</p>
          <div className="fields">
            <div className="field">
              <label htmlFor="q-interest">Minat atau keahlian</label>
              <input id="q-interest" value={niche} onChange={(e) => setNiche(e.target.value)} placeholder="contoh: masak, kebugaran, keuangan keluarga" />
            </div>
          </div>
        </div>
      )}

      {step === 2 && (
        <div>
          <h3>Apa yang paling bikin pusing sekarang?</h3>
          <p className="mute">Boleh pilih lebih dari satu.</p>
          <div className="chips">
            {PROBLEMS.map((p) => (
              <button key={p.id} type="button" className="chip" aria-pressed={problems.includes(p.id)} onClick={() => toggleProblem(p.id)}>{p.label}</button>
            ))}
          </div>
        </div>
      )}

      {step === 3 && path && (
        <div className="result">
          <div>
            <span className="eyebrow-lp">Rekomendasi Konsultan Rekrutmen AI</span>
            <h3>Tim AI untuk {PATH_TEAMS[path].title.toLowerCase()}{path === "fisik" && category ? ` (${category.toLowerCase()})` : ""}</h3>
            <p className="mute">{PATH_TEAMS[path].note}</p>
            {path === "fisik" && (category === "Kesehatan" || category === "Kecantikan & skincare") && (
              <p className="mute small">Untuk kategori ini, klaim produk di setiap konten dan halaman dicek ketat sebelum tayang.</p>
            )}
            <div className="cta">
              <a className="lpbtn pri" href={waLink(summary())}>Konsultasi gratis via WhatsApp</a>
              <a className="lpbtn sec" href="#kalkulator">Hitung hematnya</a>
            </div>
            <button type="button" className="lpbtn sec" style={{ marginTop: 12, minHeight: 40 }} onClick={reset}>Ulangi kuis</button>
          </div>
          <div>
            <b>Urutan rekrut yang kami sarankan</b>
            <div className="teamlist">
              {team.map((m, n) => (
                <div className="tm" key={m.id}>
                  <span className="n">{n + 1}</span>
                  <Avatar name={m.name} color={m.color} />
                  <div><b>{m.name}</b><span>{m.role}</span></div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {step > 0 && step < 3 && (
        <div className="qnav">
          <button type="button" className="lpbtn sec" onClick={() => setStep(step - 1)}>Kembali</button>
          <button type="button" className="lpbtn pri" disabled={step === 1 && !detailReady} onClick={() => setStep(step + 1)}>
            {step === 2 ? "Lihat rekomendasi tim" : "Lanjut"}
          </button>
        </div>
      )}
    </div>
  );
}
