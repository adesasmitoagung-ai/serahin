/**
 * Claim Library: tipe aturan dan contoh awal per kategori produk.
 * Contoh hanya ditawarkan lewat tombol "Pakai contoh"; tidak pernah terisi otomatis dan tidak dipaksakan.
 * Isi akhir sepenuhnya milik tenant (tabel claim_rules), dibaca Sekar (naskah) dan Tari (QC).
 */
export type RuleType = "allowed" | "blocked" | "forbidden_mention" | "required_text" | "pronunciation";
export type Category = "umum" | "kosmetik_kesehatan" | "fashion" | "buku";

export const RULE_TYPES: { id: RuleType; title: string; help: string; valueLabel: string; detailLabel?: string; placeholder: string; detailPlaceholder?: string }[] = [
  {
    id: "allowed", title: "Klaim yang boleh",
    help: "Klaim yang sah dipakai di naskah, beserta sumbernya. Kalau sakelar \"Wajib klaim dari daftar ini\" menyala, klaim lain akan diblok.",
    valueLabel: "Klaim", detailLabel: "Sumber", placeholder: "Contoh: Mengandung niacinamide 5%", detailPlaceholder: "Contoh: kemasan",
  },
  {
    id: "blocked", title: "Overclaim yang diblok",
    help: "Kata atau frasa janji berlebihan. Naskah yang memuatnya diblok sebelum sampai ke persetujuan.",
    valueLabel: "Kata/frasa", placeholder: "Contoh: sembuh total",
  },
  {
    id: "forbidden_mention", title: "Larangan sebut",
    help: "Hal yang tidak boleh muncul sama sekali, misalnya nama tokoh, izin yang belum ada, testimoni karangan, harga karangan.",
    valueLabel: "Yang dilarang", placeholder: "Contoh: menyebut nama dokter",
  },
  {
    id: "required_text", title: "Teks layar wajib",
    help: "Teks yang harus selalu tampil di video.",
    valueLabel: "Teks", placeholder: "Contoh: Hasil dapat berbeda pada tiap orang",
  },
  {
    id: "pronunciation", title: "Kamus pelafalan",
    help: "Cara mengucapkan kata tertentu di voice-over.",
    valueLabel: "Kata", detailLabel: "Diucapkan", placeholder: "Contoh: niacinamide", detailPlaceholder: "Contoh: nia-sina-mid",
  },
];

export const CATEGORIES: { id: Category; label: string }[] = [
  { id: "umum", label: "Umum" },
  { id: "kosmetik_kesehatan", label: "Kosmetik & kesehatan" },
  { id: "fashion", label: "Fashion" },
  { id: "buku", label: "Buku" },
];

export type TemplateRule = { rule_type: RuleType; value: string; detail?: string };

const COMMON: TemplateRule[] = [
  { rule_type: "blocked", value: "pasti berhasil" },
  { rule_type: "blocked", value: "100% dijamin" },
  { rule_type: "blocked", value: "satu-satunya di Indonesia" },
  { rule_type: "forbidden_mention", value: "harga atau diskon yang tidak ada di info produk" },
  { rule_type: "forbidden_mention", value: "testimoni pelanggan karangan" },
];

export const TEMPLATES: Record<Category, TemplateRule[]> = {
  umum: COMMON,
  kosmetik_kesehatan: [
    ...COMMON,
    { rule_type: "blocked", value: "sembuh" },
    { rule_type: "blocked", value: "menyembuhkan" },
    { rule_type: "blocked", value: "instan" },
    { rule_type: "blocked", value: "permanen" },
    { rule_type: "blocked", value: "dalam 7 hari" },
    { rule_type: "blocked", value: "tanpa efek samping" },
    { rule_type: "forbidden_mention", value: "nama dokter atau tokoh publik" },
    { rule_type: "forbidden_mention", value: "nomor BPOM/izin yang belum dimiliki" },
    { rule_type: "required_text", value: "Hasil dapat berbeda pada tiap orang" },
  ],
  fashion: [
    ...COMMON,
    { rule_type: "forbidden_mention", value: "bahan atau ukuran yang tidak ada di katalog" },
    { rule_type: "blocked", value: "anti kusut selamanya" },
  ],
  buku: [
    ...COMMON,
    { rule_type: "forbidden_mention", value: "kutipan yang tidak ada di naskah" },
    { rule_type: "forbidden_mention", value: "klaim best seller tanpa data" },
  ],
};
