import Link from "next/link";
import { Inter, Space_Grotesk } from "next/font/google";
import "./landing.css";
import { CONSULTANT, CORE, FAQ, HEADLINES, PRICING, SAMPLE_TESTIMONIALS, SHOW_SAMPLE_TESTIMONIALS, WAITLIST, waLink, type Employee, type HeadlineVariant } from "./data";
import { Avatar, Office } from "./office";
import { Quiz } from "./quiz";
import { Calculator } from "./calculator";

const head = Space_Grotesk({ subsets: ["latin"], weight: ["500", "600", "700"], variable: "--lp-head" });
const body = Inter({ subsets: ["latin"], variable: "--lp-body" });

const QUIZ_CTA = "Cek kebutuhan tim AI saya, gratis";

function EmployeeCard({ m }: { m: Employee }) {
  return (
    <article className="emp">
      <div className="h">
        <Avatar name={m.name} color={m.color} />
        <div><b>{m.name}</b><span>{m.role}</span></div>
        {m.status === "waitlist" && <span className="tag soon">Daftar tunggu</span>}
      </div>
      <p>{m.does}</p>
      <div className="in"><b>Di dalamnya:</b> {m.inside}</div>
    </article>
  );
}

export function Landing({ variant = "gabungan" }: { variant?: HeadlineVariant }) {
  const hl = HEADLINES[variant];
  const hasWa = Boolean((process.env.NEXT_PUBLIC_WA_NUMBER ?? "").replace(/\D/g, ""));
  const waConsult = waLink("Halo serahin.ai, saya mau konsultasi gratis soal karyawan AI untuk bisnis saya.");
  const waFounder = waLink("Halo serahin.ai, saya mau konsultasi dengan founder untuk kebutuhan karyawan AI custom / enterprise.");

  return (
    <div className={`lp ${head.variable} ${body.variable}`}>
      <header className="top"><div className="wrap">
        <a className="logo" href="#top">serahin<b>.ai</b></a>
        <nav className="nav" aria-label="Utama">
          <a href="#kuis">Kuis tim AI</a><a href="#kalkulator">Kalkulator hemat</a><a href="#cara-kerja">Cara kerja</a>
          <a href="#karyawan">Karyawan AI</a><a href="#paket">Paket</a><a href="#faq">FAQ</a>
        </nav>
        <Link className="lpbtn sec" href="/login">Masuk</Link>
        <a className="lpbtn pri" href="#kuis">Cek kebutuhan, gratis</a>
      </div></header>

      <main id="top">
        <section className="band"><div className="wrap hero">
          <div>
            <h1>{hl.h1}</h1>
            <p className="lead">{hl.sub}</p>
            <div className="cta">
              <a className="lpbtn pri" href="#kuis">{variant === "gabungan" ? "Susun tim AI saya, gratis" : QUIZ_CTA}</a>
              <a className="lpbtn sec" href="#kalkulator">Hitung hemat biaya</a>
            </div>
            <div className="proof">
              <div><b>1 tim</b><span>gantikan tools AI yang terpisah-pisah</span></div>
              <div><b>Gratis</b><span>Konsultan Rekrutmen AI</span></div>
              <div><b>24 jam</b><span>bekerja tanpa cuti</span></div>
              <div><b>100%</b><span>hasil lewat persetujuan Anda</span></div>
            </div>
          </div>
          <Office />
        </div></section>

        <section className="strip"><div className="wrap">
          <b>Bekerja di kanal yang sudah Anda pakai</b>
          <span>WhatsApp</span><span>Instagram</span><span>TikTok</span><span>Facebook</span><span>YouTube</span><span>Google Sheets</span><span>Marketplace</span>
        </div></section>

        <section className="band" id="bingung-ai"><div className="wrap angle">
          <div>
            <span className="eyebrow-lp">Untuk yang bingung soal AI</span>
            <h2>Sudah dengar AI bisa bantu bisnis, tapi tidak tahu harus mulai dari mana?</h2>
            <p className="lead">Anda tidak perlu paham prompt, tools, atau istilah teknis. Ceritakan bisnis Anda, dan Konsultan Rekrutmen AI kami menyusun tim karyawan AI yang pas, lengkap dengan urutan rekrutnya.</p>
            <div className="cta"><a className="lpbtn pri" href="#kuis">{QUIZ_CTA}</a></div>
          </div>
          <div className="pains">
            <div className="pain"><span className="ic">?</span><div><h3>Terlalu banyak pilihan tools</h3><p>Setiap minggu ada aplikasi AI baru. Bingung mana yang benar-benar menghasilkan untuk bisnis Anda.</p></div></div>
            <div className="pain"><span className="ic">!</span><div><h3>Takut hasilnya asal-asalan</h3><p>Konten dan balasan AI yang salah bisa merusak nama bisnis. Di serahin, semua hasil menunggu persetujuan Anda.</p></div></div>
            <div className="pain"><span className="ic">→</span><div><h3>Tidak ada waktu belajar</h3><p>Karyawan AI belajar dari materi bisnis Anda: produk, harga, FAQ, dan gaya bicara. Anda cukup memutuskan.</p></div></div>
          </div>
        </div></section>

        <section className="band" id="kuis" style={{ background: "var(--card)", borderBlock: "1px solid var(--line)" }}><div className="wrap">
          <span className="eyebrow-lp">Kuis 1 menit</span>
          <h2>Cek tim karyawan AI yang cocok untuk bisnis Anda</h2>
          <p className="lead">Tiga jalur: produk fisik, produk digital, atau belum punya produk. Hasilnya rekomendasi tim dan urutan rekrut dari Konsultan Rekrutmen AI.</p>
          <Quiz />
        </div></section>

        <section className="band" id="pusing-sdm"><div className="wrap angle">
          <div>
            <span className="eyebrow-lp">Untuk yang pusing soal karyawan</span>
            <h2>Bisnis tumbuh, tapi tim kurang dan biaya SDM terus naik</h2>
            <p className="lead">Konten harus tayang tiap hari, chat masuk tengah malam, calon pembeli lupa di-follow-up. Merekrut orang untuk semua itu mahal, lama, dan berisiko resign di tengah jalan.</p>
            <div className="cta"><a className="lpbtn pri" href="#kuis">{QUIZ_CTA}</a><a className="lpbtn sec" href="#kalkulator">Hitung hematnya di bawah</a></div>
          </div>
          <div className="pains">
            <div className="pain"><span className="ic">Rp</span><div><h3>Gaji, BPJS, dan tunjangan</h3><p>Biaya satu orang tidak berhenti di gaji. Ada iuran, alat kerja, THR, dan biaya rekrut ulang saat ada yang keluar.</p></div></div>
            <div className="pain"><span className="ic">⏱</span><div><h3>Chat lewat jam kerja</h3><p>Calon pembeli bertanya malam hari dan akhir pekan. Kalau tidak dibalas cepat, mereka pindah ke penjual lain.</p></div></div>
            <div className="pain"><span className="ic">↺</span><div><h3>Calon pembeli tanpa follow-up</h3><p>Yang sudah tanya harga tapi tidak dihubungi lagi adalah omzet yang terlewat setiap minggu.</p></div></div>
          </div>
        </div></section>

        <section className="band" id="kalkulator" style={{ paddingTop: 0 }}><div className="wrap">
          <span className="eyebrow-lp">Kalkulator hemat biaya</span>
          <h2>Bandingkan biaya tim Anda dengan tim karyawan AI</h2>
          <p className="lead">Masukkan jumlah orang dan gaji tim Anda sendiri. Semua angka dari Anda, kami hanya menghitungnya.</p>
          <Calculator />
        </div></section>

        <section className="band how" id="cara-kerja"><div className="wrap">
          <h2>Dari kuis sampai karyawan AI bekerja</h2>
          <p className="lead">Tidak perlu tim IT. Karyawan AI belajar dari materi bisnis Anda, lalu bekerja dengan aturan yang Anda tentukan.</p>
          <div className="steps">
            <div className="step"><div className="n">1</div><h3>Konsultasi dan pilih tim</h3><p>Konsultan Rekrutmen AI memetakan kebutuhan Anda dan menyarankan karyawan yang direkrut lebih dulu.</p><ul><li>Mulai dari satu karyawan</li><li>Tambah kapan saja tanpa kontrak panjang</li></ul></div>
            <div className="step"><div className="n">2</div><h3>Ajari dengan 3 hal</h3><p>Semua karyawan AI menyesuaikan diri lewat tiga pengaturan yang sama.</p><ul><li>Pengetahuan: produk, harga, FAQ, SOP</li><li>Aturan &amp; gaya: nada bicara, kalimat terlarang</li><li>Integrasi: WhatsApp, media sosial, Sheets</li></ul></div>
            <div className="step"><div className="n">3</div><h3>Setujui dan pantau</h3><p>Lihat kantor tim AI Anda bekerja secara langsung. Hasil masuk ke kotak persetujuan.</p><ul><li>Satu klik setuju atau minta revisi</li><li>Laporan hasil mingguan</li></ul></div>
          </div>
          <div className="ladder" aria-label="Tingkat kepercayaan bertahap">
            <div><b>Minggu 1</b>AI menyiapkan, Anda menyetujui semuanya</div>
            <div><b>Minggu 2–4</b>Konten rutin cukup dicek sekilas</div>
            <div><b>Bulan 2</b>Balasan FAQ jalan otomatis</div>
            <div><b>Bulan 3</b>Anda hanya memutuskan hal penting</div>
          </div>
        </div></section>

        <section className="band" id="karyawan"><div className="wrap">
          <h2>Kenalan dengan karyawan AI kami</h2>
          <p className="lead">Setiap karyawan punya satu tugas yang jelas dan menyerahkan hasilnya ke rekan berikutnya, seperti tim sungguhan: dari konten, ke halaman jualan, ke WhatsApp, sampai follow-up.</p>
          <div className="free">
            <Avatar name={CONSULTANT.name} color={CONSULTANT.color} size={56} />
            <div><span className="eyebrow-lp" style={{ marginBottom: 6 }}>Karyawan pertama, gratis</span><br /><b>{CONSULTANT.name}</b><p>{CONSULTANT.does}</p></div>
            <a className="lpbtn pri" href="#kuis">Mulai konsultasi</a>
          </div>
          <div className="grid">{CORE.map((m) => <EmployeeCard key={m.id} m={m} />)}</div>
          <h3 className="subhead">Segera hadir</h3>
          <div className="grid">{WAITLIST.map((m) => <EmployeeCard key={m.id} m={m} />)}</div>
        </div></section>

        {/* TODO(wajib sebelum ditampilkan di production): testimoni di bawah ini contoh rekaan, ganti dengan testimoni klien asli. Saat ini disembunyikan di production lewat SHOW_SAMPLE_TESTIMONIALS. */}
        {SHOW_SAMPLE_TESTIMONIALS && (
          <section className="band" id="testimoni" style={{ paddingTop: 0 }}><div className="wrap">
            <p className="sample-flag">Contoh testimoni, akan diganti dengan testimoni klien asli</p>
            <h2>Apa kata pemilik bisnis yang sudah menyerahkan kerjaannya</h2>
            <div className="testi">
              {SAMPLE_TESTIMONIALS.map((t) => (
                <figure key={t.name}>
                  <blockquote>&ldquo;{t.quote}&rdquo;</blockquote>
                  <figcaption><Avatar name={t.name} color={t.color} /><span><b>{t.name}</b>{t.business}</span></figcaption>
                </figure>
              ))}
            </div>
          </div></section>
        )}

        <section className="band" id="paket" style={{ background: "var(--card)", borderBlock: "1px solid var(--line)" }}><div className="wrap">
          <h2>Bayar per karyawan, bukan per kursi</h2>
          <p className="lead">Tanpa biaya rekrutmen, BPJS, atau pesangon. Mulai dari satu karyawan, lalu tambah sesuai pertumbuhan bisnis.</p>
          <div className="price">
            <div className="plan">
              <h3>Mulai</h3>
              <div className="from">mulai dari</div>
              <div className="amt">{PRICING.startFromPerMonth}<small>/karyawan/bln</small></div>
              <div className="who">Rekrut satu karyawan AI dulu</div>
              <ul><li>Konsultan Rekrutmen AI gratis</li><li>Pilih 1 karyawan AI</li><li>Kantor tim AI &amp; kotak persetujuan</li><li>Tambah karyawan kapan saja</li></ul>
              <a className="lpbtn sec" href="#kuis">Cek kebutuhan tim saya</a>
            </div>
            <div className="plan hot">
              <span className="flag">Paling dipilih</span>
              <h3>Tim</h3>
              <div className="from">harga sesuai tim</div>
              <div className="amt">Hasil kuis</div>
              <div className="who">2 sampai 5 karyawan yang saling menyerahkan pekerjaan</div>
              <ul><li>Tim dari rekomendasi konsultan</li><li>Hitung hemat dari gaji tim Anda</li><li>Konten, halaman jualan, sampai closing</li><li>Laporan hasil mingguan</li></ul>
              <a className="lpbtn pri" href={waConsult}>Konsultasi gratis</a>
            </div>
            <div className="plan dark">
              <h3>Enterprise / Custom</h3>
              <div className="from">untuk kebutuhan khusus</div>
              <div className="amt">Custom</div>
              <div className="who">Tim besar, banyak cabang, atau proses bisnis yang unik</div>
              <ul><li>Karyawan AI disesuaikan dengan proses Anda</li><li>Integrasi dengan sistem yang sudah ada</li><li>Setup dan pendampingan</li><li>Operator serahin yang mengawasi</li></ul>
              <a className="lpbtn sun" href={waFounder}>Konsultasi dengan founder</a>
            </div>
          </div>
          <p className="note">Biaya pihak ketiga seperti WhatsApp API dan iklan dibayar terpisah sesuai pemakaian.</p>
        </div></section>

        <section className="band"><div className="wrap">
          <h2>Data Anda tetap milik Anda</h2>
          <div className="trust">
            <div className="tc"><h3>Terisolasi per bisnis</h3><p>Setiap klien punya ruang data sendiri. Karyawan AI satu bisnis tidak bisa membaca data bisnis lain.</p></div>
            <div className="tc"><h3>Selalu ada persetujuan</h3><p>Tidak ada konten tayang atau pesan massal terkirim tanpa izin Anda, sampai Anda sendiri melonggarkannya.</p></div>
            <div className="tc"><h3>Data pribadi disaring</h3><p>Nomor dan nama pelanggan dihapus sebelum percakapan dipakai sebagai bahan ide konten.</p></div>
            <div className="tc"><h3>Server di Singapura</h3><p>Dekat dengan Indonesia sehingga dashboard terasa cepat.</p></div>
          </div>
        </div></section>

        <section className="band" id="faq" style={{ paddingTop: 0 }}><div className="wrap faq">
          <div><h2>Pertanyaan yang sering muncul</h2><p className="lead">Belum terjawab? Tanya langsung lewat WhatsApp.</p></div>
          <div>{FAQ.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>
        </div></section>

        <section className="band final" id="konsultasi"><div className="wrap">
          <h2>Mulai dari satu pertanyaan: tim AI seperti apa yang bisnis Anda butuhkan?</h2>
          <p className="lead">Isi kuis 1 menit atau langsung konsultasi. Kami petakan pekerjaan mana yang paling cepat diserahkan ke karyawan AI, lengkap dengan perkiraan biayanya.</p>
          <div className="cta">
            <a className="lpbtn sun" href="#kuis">{QUIZ_CTA}</a>
            <a className="lpbtn sec" href={waConsult}>Chat via WhatsApp</a>
          </div>
          {!hasWa && <p className="small" style={{ color: "#ffd0e6", marginTop: 14 }}>Nomor WhatsApp bisnis akan dipasang di sini.</p>}
        </div></section>
      </main>

      <footer><div className="wrap">
        <a className="logo" href="#top">serahin.ai</a>
        <nav><a href="#kuis">Kuis tim AI</a><a href="#kalkulator">Kalkulator</a><a href="#karyawan">Karyawan AI</a><a href="#paket">Paket</a><a href="#faq">FAQ</a><Link href="/login">Masuk ke workspace</Link></nav>
        <span style={{ marginLeft: "auto" }}>© 2026 serahin.ai</span>
      </div></footer>
    </div>
  );
}
