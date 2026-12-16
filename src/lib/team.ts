/**
 * The AI team as the client sees it: each AI employee is a persona over one agent (or a
 * job kind) of the runtime. Status is derived from real rows (jobs, content, signals),
 * never simulated. Employees whose integration is not live yet say so plainly.
 * Teks memakai token kosakata ({produk}, {pemilik}, ...); selalu tampilkan lewat memberFor/liveState/jobSentence
 * dengan kosakata tenant (lib/workspace/vocab) supaya klien non-buku tidak melihat istilah buku.
 */
import { VOCAB, say, type Vocab } from "@/lib/workspace/vocab";

export type Room = "riset" | "studio" | "distribusi";
export type Status = "work" | "wait" | "done" | "soon";

export type Member = {
  id: string;
  name: string;
  role: string;
  room: Room;
  color: string;
  job: string;
  how: string[];
  /** agent / job kinds this employee owns */
  kinds: string[];
  /** funnel stage they mainly serve */
  stage: "tofu" | "mofu" | "bofu";
};

export const ROOMS: { id: Room; name: string; desc: string }[] = [
  { id: "riset", name: "Riset & Strategi", desc: "Menentukan apa yang perlu dibicarakan" },
  { id: "studio", name: "Studio Produksi", desc: "Naskah dan video dengan wajah serta suara {pemilik}" },
  { id: "distribusi", name: "Distribusi & Penjualan", desc: "Tayang, membalas, dan mengarahkan ke pembelian" },
];

export const TEAM: Member[] = [
  { id: "laras", name: "Laras", role: "Riset Topik {Produk}", room: "riset", color: "#2f9e8f", stage: "tofu", kinds: ["kb_embed", "book_research"],
    job: "Membaca {isi} per bagian dan mencari topik yang benar-benar dicari {pelanggan}.",
    how: ["Mempelajari {bahan} dan menandai kutipan kuat", "Mencocokkan tema bab dengan pertanyaan yang dicari orang", "Menyerahkan daftar topik ke Arif (Strategist)"] },
  { id: "bima", name: "Bima", role: "Pemantau Tren Viral", room: "riset", color: "#3a86c8", stage: "tofu", kinds: ["viral_scout", "research_harvest"],
    job: "Memantau Reels, TikTok, dan Shorts yang sedang naik di {tema}, lalu mengambil formatnya (bukan menyalin videonya).",
    how: ["Memindai video yang sedang naik", "Mencatat hook, struktur, dan durasi yang berhasil", "Mengusulkan format serupa yang sesuai {isi}"] },
  { id: "nadia", name: "Nadia", role: "Perangkum Chat Pelanggan", room: "riset", color: "#8a63d2", stage: "mofu", kinds: ["conversation_miner"],
    job: "Merangkum pertanyaan dan keberatan calon {pelanggan} dari DM dan WhatsApp menjadi ide konten. Data pribadi selalu dihapus.",
    how: ["Mengelompokkan pertanyaan yang sering muncul", "Mencatat alasan orang ragu membeli", "Mengubahnya menjadi ide konten untuk Arif"] },
  { id: "arif", name: "Arif", role: "Perencana Konten", room: "riset", color: "#0f766e", stage: "tofu", kinds: ["plan_day", "studio_angles"],
    job: "Menyusun rencana konten harian dengan 5 pilar (inspirasi, edukasi, cerita, bukti sosial, penjualan) untuk setiap platform.",
    how: ["Menggabungkan topik dari {sumber}, tren, dan percakapan", "Membagi ke tahap kenal, terhubung, dan membeli", "Menyerahkan brief ke Sekar (Scriptwriter)"] },
  { id: "sekar", name: "Sekar", role: "Penulis Naskah", room: "studio", color: "#d9480f", stage: "tofu", kinds: ["write_script", "write_scenes"],
    job: "Menulis hook, naskah, teks layar, dan caption yang berbeda untuk setiap platform, dengan gaya bicara {pemilik}.",
    how: ["Mengambil brief dan kutipan dari {sumber}", "Menulis naskah dengan hook di 2 detik pertama", "Menyerahkan ke Tari untuk QC"] },
  { id: "tari", name: "Tari", role: "Pemeriksa Mutu & Klaim", room: "studio", color: "#5c7cfa", stage: "mofu", kinds: ["qc"],
    job: "Memastikan kutipan sesuai {sumber}, nada konsisten, tidak ada klaim berlebihan, dan musik serta footage aman hak cipta.",
    how: ["Mencocokkan kutipan dengan naskah asli", "Mengecek nada dan kalimat terlarang", "Meneruskan ke {pemilik} untuk persetujuan"] },
  { id: "dimas", name: "Dimas", role: "Pembuat Video", room: "studio", color: "#c2255c", stage: "tofu", kinds: ["produce", "video_poll", "render_visuals", "media_poll", "render_scene", "compose_video", "library_image"],
    job: "Membuat video dengan AI Twin (wajah dan suara {pemilik}) atau rekaman asli, lengkap dengan subtitle dan label AI.",
    how: ["Mengambil naskah yang sudah disetujui", "Membuat video AI Twin atau mengedit rekaman asli", "Menambah subtitle dan label AI, format 9:16 dan 16:9"] },
  { id: "yoga", name: "Nathan", role: "Pengatur Jadwal Tayang", room: "distribusi", color: "#1098ad", stage: "tofu", kinds: ["build_publications"],
    job: "Menyiapkan dan menayangkan konten ke Instagram, Facebook, TikTok, dan YouTube di jam terbaik, dengan kode pelacak penjualan.",
    how: ["Menyesuaikan ukuran dan caption per platform", "Memilih jam tayang terbaik", "Menayangkan dan mencatat kode pelacak untuk tiap posting"] },
  { id: "rani", name: "Hazna", role: "Admin WhatsApp & Closing", room: "distribusi", color: "#2b8a3e", stage: "bofu", kinds: ["wa_kit", "lead_classify"],
    job: "Membaca chat calon pembeli dan menaruhnya di tahap Cold, Warm, Hot, atau Customer, lalu menyiapkan balasan WhatsApp & DM yang mengantar sampai membeli: FAQ, jawaban keberatan, closing, dan broadcast. Balas otomatis 24 jam menyusul setelah WhatsApp Business API terhubung.",
    how: ["Membaca harga, link beli, dan bonus dari jawaban tim", "Menjawab keberatan yang ditemukan Nadia dari percakapan", "Mengelola daftar WhatsApp {pelanggan} yang sudah setuju dihubungi"] },
  { id: "fajar", name: "Aiza", role: "Follow-up & Ulasan", room: "distribusi", color: "#e67700", stage: "bofu", kinds: ["follow_up_kit"],
    job: "Menyusun pengingat tamu acara, alur {awal} sampai memberi ulasan, dan permintaan review setelah {produk} diterima.",
    how: ["Pengingat RSVP H-3, H-1, dan pagi hari-H", "Mengantar {awal} dari percobaan pertama sampai ulasan", "Mencatat ulasan ke papan ulasan"] },
  { id: "citra", name: "Citra", role: "Penghubung Media & Kreator", room: "distribusi", color: "#ae3ec9", stage: "mofu", kinds: ["outreach_kit"],
    job: "Menyiapkan pitch ke media, podcast, bookstagrammer, dan BookTok creator, lalu menindaklanjutinya.",
    how: ["Menyusun daftar media dan creator yang relevan", "Menulis pitch dan press kit", "Menindaklanjuti dan mencatat jadwal interview"] },
  { id: "wulan", name: "Wulan", role: "Pengelola Komunitas", room: "distribusi", color: "#f76707", stage: "mofu", kinds: ["community_kit"],
    job: "Merancang reading circle, live Q&A, dan Meet the Author agar {pelanggan} merasa jadi bagian dari percakapan.",
    how: ["Merancang topik diskusi dari {isi}", "Mengundang komunitas yang relevan", "Merangkum diskusi menjadi konten"] },
  { id: "reza", name: "Brham", role: "Analis Iklan & Hasil", room: "distribusi", color: "#495057", stage: "bofu", kinds: ["ads_report"],
    job: "Membaca hasil konten dan iklan Meta/TikTok, lalu menyusun laporan mingguan dan rekomendasi.",
    how: ["Mengumpulkan hasil per posting lewat kode pelacak", "Membandingkan materi mana yang paling menghasilkan", "Melaporkan hasil dan rekomendasi tiap minggu"] },
];

export const TWIN = {
  id: "twin", name: "AI Twin", role: "Wajah & suara {pemilik}", color: "#d99a00",
  job: "Versi digital {pemilik} yang belajar dari satu video rekaman: wajah, suara, intonasi, dan gaya bicara. Dipakai untuk insight dan kutipan harian; cerita personal tetap memakai rekaman asli.",
  how: ["{Pemilik} merekam satu sesi master (±1 jam)", "AI mempelajari wajah, suara, dan gaya bicara", "Setiap video tetap menunggu persetujuan dan diberi label AI"],
};

/** Salinan karyawan dengan teks dalam kosakata tenant. */
export function memberFor<M extends { role: string; job: string; how: string[] }>(m: M, v: Vocab): M {
  return { ...m, role: say(m.role, v), job: say(m.job, v), how: m.how.map((h) => say(h, v)) };
}

export const memberById = (id: string, v: Vocab = VOCAB.umum) => {
  const m = TEAM.find((x) => x.id === id);
  return m && memberFor(m, v);
};
export const memberByKind = (kind: string) => TEAM.find((m) => m.kinds.includes(kind));

export type Facts = {
  jobs: { kind: string; status: string; created_at: string; last_error: string | null }[];
  kbDocs: number;
  kbChunks: number;
  signals: Record<"book" | "viral" | "conversation", number>;
  items: Record<string, number>;
  publications: { scheduled: number; published: number; exported: number };
  channels: number;
  avatarReady: boolean;
  researchEnabled: boolean;
  /** latest deliverable count per employee id (agent_outputs) */
  outputs?: Record<string, number>;
  /** contacts per segment */
  contacts?: Record<string, number>;
};

export type Live = { status: Status; text: string; progress: number; metrics: [string, string][] };

const n = (v: number) => v.toLocaleString("id-ID");

/** Map real facts to what each employee is doing right now. */
export function liveState(m: Member | typeof TWIN, f: Facts, v: Vocab = VOCAB.umum): Live {
  const l = liveStateRaw(m, f);
  return { ...l, text: say(l.text, v), metrics: l.metrics.map(([a, b]) => [say(a, v), say(b, v)] as [string, string]) };
}

function liveStateRaw(m: Member | typeof TWIN, f: Facts): Live {
  const running = (kinds: string[]) => f.jobs.find((j) => kinds.includes(j.kind) && (j.status === "running" || j.status === "queued"));
  const it = (s: string) => f.items[s] ?? 0;
  switch (m.id) {
    case "laras": {
      if (running(["kb_embed"])) return { status: "work", text: "Sedang mempelajari {isi}", progress: 50, metrics: [[n(f.kbChunks), "bagian dipelajari"], [n(f.signals.book), "topik dari {sumber}"], [n(f.kbDocs), "dokumen"]] };
      if (running(["book_research"])) return { status: "work", text: "Mencari topik dan kutipan kuat dari {sumber}", progress: 60, metrics: [[n(f.kbChunks), "bagian dipelajari"], [n(f.signals.book), "topik dari {sumber}"], [n(f.kbDocs), "dokumen"]] };
      if (!f.kbDocs) return { status: "wait", text: "Menunggu {bahan} untuk dipelajari", progress: 0, metrics: [["0", "bagian dipelajari"], ["0", "topik"], ["0", "dokumen"]] };
      return { status: "done", text: `${n(f.signals.book)} topik dari {sumber} siap dipakai`, progress: 100, metrics: [[n(f.kbChunks), "bagian dipelajari"], [n(f.signals.book), "topik dari {sumber}"], [n(f.kbDocs), "dokumen"]] };
    }
    case "bima": {
      const r = running(["viral_scout", "research_harvest"]);
      if (r) return { status: "work", text: "Memindai video yang sedang naik di {tema}", progress: 55, metrics: [[n(f.signals.viral), "format ditemukan"], ["harian", "jadwal pantau"], ["0", "video disalin"]] };
      if (!f.signals.viral && !f.researchEnabled) return { status: "wait", text: "Menunggu daftar hashtag & akun untuk dipantau", progress: 0, metrics: [["0", "format ditemukan"], ["–", "jadwal pantau"], ["0", "video disalin"]] };
      return { status: "done", text: `${n(f.signals.viral)} format viral dicatat`, progress: 100, metrics: [[n(f.signals.viral), "format ditemukan"], ["harian", "jadwal pantau"], ["0", "video disalin"]] };
    }
    case "nadia": {
      if (running(["conversation_miner"])) return { status: "work", text: "Merangkum percakapan DM & WhatsApp", progress: 50, metrics: [[n(f.signals.conversation), "insight"], ["0", "data pribadi disimpan"], ["–", "kanal"]] };
      if (!f.signals.conversation) return { status: "wait", text: "Menunggu percakapan DM & WhatsApp pertama", progress: 0, metrics: [["0", "insight"], ["0", "data pribadi disimpan"], ["–", "kanal"]] };
      return { status: "done", text: `${n(f.signals.conversation)} insight dari percakapan`, progress: 100, metrics: [[n(f.signals.conversation), "insight"], ["0", "data pribadi disimpan"], ["DM + WA", "kanal"]] };
    }
    case "arif": {
      if (running(["plan_day"])) return { status: "work", text: "Menyusun rencana konten hari ini", progress: 60, metrics: [[n(it("idea")), "ide menunggu naskah"], ["5", "pilar"], ["4", "platform"]] };
      const signals = f.signals.book + f.signals.viral + f.signals.conversation;
      if (!signals) return { status: "wait", text: "Menunggu topik dari Laras, Bima, dan Nadia", progress: 0, metrics: [["0", "ide"], ["5", "pilar"], ["4", "platform"]] };
      return { status: "done", text: `${n(it("idea") + it("scripting"))} ide di rencana`, progress: 100, metrics: [[n(it("idea")), "ide menunggu naskah"], ["5", "pilar"], ["4", "platform"]] };
    }
    case "sekar": {
      if (running(["write_script"]) || it("scripting")) return { status: "work", text: `Menulis ${n(Math.max(it("scripting"), 1))} naskah`, progress: 50, metrics: [[n(it("scripting")), "sedang ditulis"], [n(it("qc") + it("pending_approval")), "selesai ditulis"], ["4", "versi platform"]] };
      if (!it("idea")) return { status: "wait", text: "Menunggu rencana dari Arif", progress: 0, metrics: [["0", "sedang ditulis"], ["0", "selesai"], ["4", "versi platform"]] };
      return { status: "wait", text: `${n(it("idea"))} ide siap ditulis`, progress: 10, metrics: [["0", "sedang ditulis"], [n(it("qc") + it("pending_approval")), "selesai ditulis"], ["4", "versi platform"]] };
    }
    case "tari": {
      if (running(["qc"]) || it("qc")) return { status: "work", text: `Mengecek ${n(Math.max(it("qc"), 1))} naskah dengan {isi}`, progress: 60, metrics: [[n(it("qc")), "sedang dicek"], [n(it("pending_approval")), "lolos, menunggu persetujuan"], [n(it("rejected")), "dikembalikan"]] };
      if (it("pending_approval")) return { status: "wait", text: `${n(it("pending_approval"))} naskah lolos cek, menunggu persetujuan Anda`, progress: 90, metrics: [["0", "sedang dicek"], [n(it("pending_approval")), "menunggu persetujuan"], [n(it("rejected")), "dikembalikan"]] };
      return { status: "wait", text: "Menunggu naskah dari Sekar", progress: 0, metrics: [["0", "sedang dicek"], ["0", "menunggu persetujuan"], [n(it("rejected")), "dikembalikan"]] };
    }
    case "dimas": {
      if (!f.avatarReady) return { status: "wait", text: "Menunggu satu video rekaman wajah & suara Anda", progress: 0, metrics: [[n(it("producing")), "dirender"], [n(it("ready")), "video siap"], ["9:16", "format"]] };
      if (running(["produce", "video_poll"]) || it("producing")) return { status: "work", text: `Merender ${n(Math.max(it("producing"), 1))} video`, progress: 55, metrics: [[n(it("producing")), "dirender"], [n(it("ready")), "video siap"], ["9:16", "format"]] };
      return { status: it("approved") ? "wait" : "done", text: it("approved") ? `${n(it("approved"))} naskah disetujui, siap diproduksi` : `${n(it("ready"))} video siap tayang`, progress: it("approved") ? 10 : 100, metrics: [[n(it("producing")), "dirender"], [n(it("ready")), "video siap"], ["9:16", "format"]] };
    }
    case "yoga": {
      const p = f.publications;
      if (running(["build_publications"])) return { status: "work", text: "Menyiapkan caption & jadwal tayang per platform", progress: 60, metrics: [[n(p.scheduled), "terjadwal"], [n(p.published), "sudah tayang"], [n(f.channels), "akun terhubung"]] };
      if (!f.channels) return { status: "wait", text: "Menunggu akun Instagram, TikTok, Facebook & YouTube dihubungkan", progress: 0, metrics: [[n(p.scheduled), "terjadwal"], [n(p.published), "sudah tayang"], ["0", "akun terhubung"]] };
      return { status: "done", text: `${n(p.scheduled)} terjadwal, ${n(p.published)} sudah tayang`, progress: 100, metrics: [[n(p.scheduled), "terjadwal"], [n(p.published), "sudah tayang"], [n(f.channels), "akun terhubung"]] };
    }
    case "rani": case "fajar": case "citra": case "wulan": {
      const c = f.contacts ?? {};
      const out = f.outputs?.[m.id] ?? 0;
      const kind = { rani: "wa_kit", fajar: "follow_up_kit", citra: "outreach_kit", wulan: "community_kit" }[m.id]!;
      const metrics: Record<string, [string, string][]> = {
        rani: [[n(c.wa_list ?? 0), "di daftar WhatsApp"], [n(c.corporate ?? 0), "prospek corporate"], [n(out), "kit balasan"]],
        fajar: [[n(c.rsvp ?? 0), "tamu diingatkan"], [n(c.arc ?? 0), "{awal}"], [n(f.contacts?.arc_reviewed ?? 0), "ulasan masuk"]],
        citra: [[n((c.media ?? 0) + (c.podcast ?? 0) + (c.creator ?? 0)), "media & creator"], [n(f.contacts?.pr_contacted ?? 0), "sudah dihubungi"], [n(out), "set pitch"]],
        wulan: [[n(c.community ?? 0), "sesi komunitas"], [n(c.rsvp ?? 0), "tamu launch"], [n(out), "program disusun"]],
      };
      const label = { rani: "kit balasan WhatsApp & DM", fajar: "urutan pesan follow-up", citra: "pitch media & creator", wulan: "program komunitas" }[m.id]!;
      if (running([kind])) return { status: "work", text: `Sedang menyusun ${label}`, progress: 55, metrics: metrics[m.id] };
      if (!out) return { status: "wait", text: `Siap menyusun ${label}`, progress: 5, metrics: metrics[m.id] };
      return { status: "done", text: `${label[0].toUpperCase()}${label.slice(1)} siap dipakai`, progress: 100, metrics: metrics[m.id] };
    }
    case "twin":
      return f.avatarReady
        ? { status: "done", text: "Siap dipakai untuk video harian", progress: 100, metrics: [["1", "sesi rekaman"], ["0", "syuting harian"], ["100%", "disetujui {pemilik}"]] }
        : { status: "wait", text: "Menunggu satu video rekaman wajah & suara Anda", progress: 0, metrics: [["1", "sesi rekaman"], ["0", "syuting harian"], ["100%", "disetujui {pemilik}"]] };
    default: {
      const need: Record<string, string> = {
        reza: "Aktif setelah akun iklan Meta & TikTok terhubung",
      };
      return { status: "soon", text: need[m.id] ?? "Segera aktif", progress: 0, metrics: [["–", "hari ini"], ["–", "minggu ini"], ["–", "bulan ini"]] };
    }
  }
}

/** One human sentence for a job row in the activity feed. */
export function jobSentence(kind: string, status: string, v: Vocab = VOCAB.umum): string | null {
  const s = jobSentenceRaw(kind, status);
  return s && say(s, v);
}

function jobSentenceRaw(kind: string, status: string): string | null {
  const done = status === "done";
  const fail = status === "failed";
  const t: Record<string, [string, string, string]> = {
    kb_embed: ["mulai mempelajari dokumen baru", "selesai mempelajari dokumen baru", "belum berhasil mempelajari dokumen; operator sedang mengecek"],
    book_research: ["mencari topik dari {isi}", "menemukan topik baru dari {sumber}", "belum berhasil mencari topik; operator sedang mengecek"],
    viral_scout: ["menganalisis video yang sedang naik", "mencatat format viral baru", "belum berhasil menganalisis video"],
    research_harvest: ["memindai tren di Instagram, TikTok & YouTube", "selesai memindai tren hari ini", "belum berhasil memindai tren"],
    conversation_miner: ["merangkum percakapan DM & WhatsApp", "menemukan insight baru dari percakapan", "belum berhasil merangkum percakapan"],
    plan_day: ["menyusun rencana konten", "menyelesaikan rencana konten hari ini", "belum berhasil menyusun rencana"],
    write_script: ["menulis naskah", "menyelesaikan naskah dan menyerahkannya ke Tari", "belum berhasil menulis naskah"],
    qc: ["mengecek naskah", "selesai mengecek naskah", "belum berhasil mengecek naskah"],
    produce: ["mulai membuat video", "mengirim video ke studio render", "belum berhasil membuat video"],
    video_poll: ["memantau proses render video", "video selesai dirender", "render video gagal; operator sedang mengecek"],
    render_visuals: ["mulai mendesain gambar & slide", "mengirim desain ke studio gambar", "belum berhasil mendesain gambar"],
    media_poll: ["memantau proses render gambar", "gambar selesai dibuat", "sebagian gambar gagal dibuat; operator sedang mengecek"],
    build_publications: ["menyiapkan jadwal tayang", "menyiapkan caption & jadwal tayang", "belum berhasil menyiapkan jadwal"],
    lead_classify: ["membaca chat calon pembeli", "selesai mengelompokkan calon pembeli", "belum berhasil membaca chat calon pembeli"],
    wa_kit: ["menyusun kit balasan WhatsApp & DM", "menyelesaikan kit balasan WhatsApp & DM", "belum berhasil menyusun kit balasan"],
    follow_up_kit: ["menyusun urutan pesan follow-up", "menyelesaikan urutan pesan follow-up", "belum berhasil menyusun follow-up"],
    outreach_kit: ["menulis pitch media & creator", "menyelesaikan pitch media & creator", "belum berhasil menulis pitch"],
    community_kit: ["merancang program komunitas", "menyelesaikan program komunitas", "belum berhasil merancang program"],
    studio_angles: ["menyiapkan 3 pilihan angle video", "menyiapkan 3 pilihan angle video untuk Anda pilih", "belum berhasil menyiapkan angle video"],
    write_scenes: ["menulis naskah video per scene", "menyelesaikan naskah video per scene", "belum berhasil menulis naskah video"],
    render_scene: ["membuat suara narator dan gambar per scene", "mengirim suara dan gambar scene ke studio", "belum berhasil membuat suara atau gambar scene"],
    compose_video: ["menyusun video dari scene", "video selesai disusun dan siap diunduh", "belum berhasil menyusun video"],
    library_image: ["membuat gambar dari foto referensi", "menyimpan gambar baru di Perpustakaan aset", "belum berhasil membuat gambar dari referensi"],
  };
  const row = t[kind];
  if (!row) return null;
  return fail ? row[2] : done ? row[1] : row[0];
}
