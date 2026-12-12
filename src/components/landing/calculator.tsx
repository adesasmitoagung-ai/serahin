"use client";

import { useState } from "react";
import { waLink } from "./data";

type Row = { role: string; people: string; salary: string };

const DEFAULT_ROWS: Row[] = [
  { role: "Admin / CS chat", people: "", salary: "" },
  { role: "Konten & media sosial", people: "", salary: "" },
  { role: "Sales / follow-up", people: "", salary: "" },
];

/** "5.000.000" or "5000000" -> 5000000 */
const money = (s: string) => Number(s.replace(/\D/g, "")) || 0;
/** "4,5" or "4.5" -> 4.5 */
const percent = (s: string) => Number(s.replace(",", ".").replace(/[^\d.]/g, "")) || 0;
const rp = (n: number) => "Rp" + Math.round(n).toLocaleString("id-ID");
const fmtInput = (s: string) => {
  const n = money(s);
  return n ? n.toLocaleString("id-ID") : "";
};

export function Calculator() {
  const [rows, setRows] = useState<Row[]>(DEFAULT_ROWS);
  const [benefitPct, setBenefitPct] = useState("");
  const [otherPerHead, setOtherPerHead] = useState("");
  const [aiCost, setAiCost] = useState("");

  const setRow = (i: number, patch: Partial<Row>) => setRows((r) => r.map((x, n) => (n === i ? { ...x, ...patch } : x)));

  const heads = rows.reduce((a, r) => a + (Number(r.people) || 0), 0);
  const salaries = rows.reduce((a, r) => a + (Number(r.people) || 0) * money(r.salary), 0);
  const benefits = salaries * (percent(benefitPct) / 100);
  const other = heads * money(otherPerHead);
  const human = salaries + benefits + other;
  const ai = money(aiCost);
  const saving = human - ai;
  const ready = human > 0;

  const waText = [
    "Halo serahin.ai, saya pakai kalkulator hemat biaya.",
    ...rows.filter((r) => Number(r.people) > 0).map((r) => `- ${r.role}: ${r.people} orang, gaji ${rp(money(r.salary))}/bln`),
    `Biaya tim sekarang: ${rp(human)}/bln`,
    ai ? `Perkiraan tim AI: ${rp(ai)}/bln` : "Saya belum punya angka biaya tim AI.",
    "Tolong kirim hitungan dan rekomendasi tim AI lengkapnya.",
  ].join("\n");

  return (
    <div className="panel calc">
      <div>
        <h3>1. Tim yang Anda gaji sekarang (atau rencana rekrut)</h3>
        {rows.map((r, i) => (
          <div className="crow" key={i}>
            <div className="field">
              <label htmlFor={`c-role-${i}`}>Peran</label>
              <input id={`c-role-${i}`} value={r.role} onChange={(e) => setRow(i, { role: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor={`c-ppl-${i}`}>Jumlah orang</label>
              <input id={`c-ppl-${i}`} inputMode="numeric" value={r.people} placeholder="0"
                onChange={(e) => setRow(i, { people: e.target.value.replace(/\D/g, "").slice(0, 3) })} />
            </div>
            <div className="field">
              <label htmlFor={`c-sal-${i}`}>Gaji per orang / bulan</label>
              <input id={`c-sal-${i}`} inputMode="numeric" value={r.salary} placeholder="Rp"
                onChange={(e) => setRow(i, { salary: fmtInput(e.target.value) })} />
            </div>
          </div>
        ))}
        <button type="button" className="lpbtn sec" style={{ marginTop: 12, minHeight: 40 }}
          onClick={() => setRows((r) => [...r, { role: "Peran lain", people: "", salary: "" }])}>+ Tambah peran</button>

        <h3 style={{ marginTop: 28 }}>2. Biaya di luar gaji</h3>
        <div className="fields">
          <div className="field">
            <label htmlFor="c-benefit">Iuran BPJS &amp; tunjangan (% dari gaji)</label>
            <input id="c-benefit" inputMode="decimal" value={benefitPct} placeholder="%"
              onChange={(e) => setBenefitPct(e.target.value.replace(/[^\d.,]/g, "").slice(0, 5))} />
            <p className="hint">Isi sesuai iuran yang perusahaan Anda bayar. Cek tarif resmi BPJS Kesehatan dan BPJS Ketenagakerjaan.</p>
          </div>
          <div className="field">
            <label htmlFor="c-other">Biaya lain per orang / bulan</label>
            <input id="c-other" inputMode="numeric" value={otherPerHead} placeholder="Rp"
              onChange={(e) => setOtherPerHead(fmtInput(e.target.value))} />
            <p className="hint">Alat kerja, internet, ruang kerja, langganan aplikasi.</p>
          </div>
        </div>

        <h3 style={{ marginTop: 28 }}>3. Biaya tim AI</h3>
        <div className="fields">
          <div className="field">
            <label htmlFor="c-ai">Perkiraan biaya tim AI / bulan</label>
            <input id="c-ai" inputMode="numeric" value={aiCost} placeholder="Rp"
              onChange={(e) => setAiCost(fmtInput(e.target.value))} />
            <p className="hint">Belum punya angka? Kosongkan dulu. Konsultan Rekrutmen AI kami menghitungnya dari tim yang cocok untuk Anda.</p>
          </div>
        </div>
      </div>

      <div className="sum" aria-live="polite">
        <h3>Hasil hitungan Anda</h3>
        <div className="line"><span>Gaji ({heads} orang)</span><b>{rp(salaries)}</b></div>
        <div className="line"><span>BPJS &amp; tunjangan</span><b>{rp(benefits)}</b></div>
        <div className="line"><span>Biaya lain</span><b>{rp(other)}</b></div>
        <div className="line"><span>Total tim sekarang / bulan</span><b>{rp(human)}</b></div>
        <div className="line"><span>Tim AI / bulan</span><b>{ai ? rp(ai) : "belum diisi"}</b></div>
        <div className="big">
          {ready && ai ? (
            saving > 0 ? (
              <><b>{rp(saving)}</b><span>potensi hemat per bulan, atau {rp(saving * 12)} per tahun</span></>
            ) : (
              <><b>Belum hemat</b><span>Dengan angka ini tim AI belum lebih murah. Konsultasi untuk menyusun tim yang lebih ramping.</span></>
            )
          ) : (
            <><b>{ready ? rp(human * 12) : "Isi tim Anda"}</b><span>{ready ? "biaya tim per tahun. Isi biaya tim AI untuk melihat selisihnya." : "Masukkan jumlah orang dan gaji di sebelah kiri."}</span></>
          )}
        </div>
        <a className="lpbtn sun" href={waLink(waText)} aria-disabled={!ready}>Kirim hasil ke WhatsApp, dapat rekomendasi tim</a>
        <p className="small" style={{ color: "#ffd0e6", marginTop: 12 }}>
          Hitungan ini dari angka yang Anda isi sendiri, belum termasuk THR, pesangon, dan biaya rekrutmen. Karyawan AI tetap bekerja dengan persetujuan Anda.
        </p>
      </div>
    </div>
  );
}
