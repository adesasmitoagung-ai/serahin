# serahin.ai: Design System (MASTER)

Sumber kebenaran tampilan dashboard klien (`/t/[slug]`). Dibaca sebelum mengubah UI apa pun (lihat AGENTS.md aturan 8).
Dibuat dengan skill `ui-ux-pro-max` (`--design-system`, density 6, motion 3). Palet hasil generator (indigo/emerald)
**ditolak** karena tidak sesuai draft yang disepakati Pak Ade ("Mockup dashboard member serahin.ai", magenta & cream).
Yang dipakai: pola, checklist, dan aturan UX dari skill + palet merek di bawah.

## Warna (token di `src/app/globals.css`, bisa ditimpa per tenant lewat `themeVars(branding)`)

| Token | Nilai | Peran |
|---|---|---|
| `--brand` | #c2186f | Tombol utama, link, angka aktif |
| `--brand-ink` | #7e1048 | Hover tombol, teks di atas brand-soft |
| `--brand-soft` | #fbe8f1 | Latar ikon, status terpilih |
| `--brand-line` | #f0c6da | Garis kartu dan input |
| `--accent` | #d99a00 | Cincin fokus keyboard, sorotan kecil |
| `--ground` / `--ground-2` | #fbf7f2 / #f8f1ee | Latar halaman / chip |
| `--ink` / `--ink-2` / `--ink-3` | #2a1520 / #5b4450 / #6f5a66 | Teks utama / isi / keterangan (5.9:1 di cream) |

Kuning (`amber`) hanya untuk "menunggu Anda"; merah hanya untuk gagal. Warna selalu disertai teks atau ikon.

## Tipografi
Plus Jakarta Sans (next/font, `--font-jakarta`). Skala: `.page-title` 24/28 bold, `.section-title` 18 bold,
isi 14–15, keterangan 12. Minimum 12px. Tanpa huruf kapital semua dan tanpa tracking lebar.

## Komponen bersama
- `.btn` (satu aksi utama per area), `.btn-ghost` (aksi kedua), `.card`, `.chip`, `.badge`, `.eyebrow`, `.page-lead`, `.stat-label`.
- `components/media-frames.tsx`: PhoneFrame, PhotoStack, FaceGrid, ScriptSheet, SceneStrip (contoh visual fitur).
- `components/file-picker.tsx`: wajib untuk semua unggahan (jangan pakai `<input type="file">` mentah).
- `content-card.tsx`: `FORMAT_LABEL` dan `STATUS_LABEL`; jangan pernah menampilkan kode database ke klien.
- Ikon: lucide-react, `aria-hidden`; tanpa emoji sebagai ikon.

## Pola halaman
1. Eyebrow (nama menu) + `.page-title` berupa manfaat ("Bahan yang dipelajari tim AI Anda") + `.page-lead` satu-dua kalimat.
2. Satu aksi utama paling atas. Daftar "Perlu Anda lakukan" lebih dulu dari statistik.
3. Fitur selalu tampil dengan contoh visual, manfaat, kredit, dan satu CTA.
4. Keadaan kosong = ajakan bertindak dengan link ke langkah berikutnya.
5. Data yang sama tidak boleh muncul dua kali di satu halaman.

## Bahasa (dari `.claude/product-marketing.md` + skill copywriting)
Sapaan "Anda", kalimat pendek, kata kerja aktif, karyawan disebut nama + perannya dalam bahasa Indonesia
("Sekar, Penulis Naskah"). Dilarang di UI klien: knowledge base, tenant, render, QC, angle, niche, scheduler,
UTM, master, pipeline. Istilah konten yang populer tetap dipakai: hook, caption, scene (keputusan Pak Ade, 16 Des 2026). CTA menyebut hasilnya ("Minta tim menyusun rencana", bukan "Submit"). Tidak ada klaim,
testimoni, atau angka karangan. Tidak pernah rupiah atau biaya provider; hanya kredit.

## Checklist sebelum PR (ui-ux-pro-max)
- [ ] Tanpa emoji sebagai ikon; semua elemen klik `cursor-pointer` dan transisi 150–300 ms
- [ ] Kontras teks ≥ 4.5:1; fokus keyboard terlihat (`:focus-visible` accent)
- [ ] Target sentuh ≥ 24px (web WCAG 2.2), tombol utama ≥ 40px
- [ ] `prefers-reduced-motion` dihormati
- [ ] Foto pratinjau lokal 1440 dan 390 (DSF=2), dicek sendiri sebelum dikirim
