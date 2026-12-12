"use client";

import { useEffect, useState } from "react";
import { byId } from "./data";

const ROOMS: [string, { id: string; doing: string }[]][] = [
  ["Riset & Konten", [{ id: "arif", doing: "Menyusun rencana konten besok" }, { id: "sekar", doing: "Menulis 6 naskah" }]],
  ["Studio & Halaman", [{ id: "dimas", doing: "Merender 4 video AI Twin" }, { id: "landing", doing: "Membuat halaman promo" }]],
  ["Penjualan", [{ id: "hazna", doing: "Lead baru: Hot" }, { id: "aiza", doing: "Follow-up 12 calon pembeli" }]],
];

const EVENTS: [string, string][] = [
  ["Arif", "menemukan 4 topik yang sedang dicari calon pembeli"],
  ["Hazna", "menandai chat \"sudah transfer?\" sebagai Hot"],
  ["Sekar", "menyelesaikan naskah Reels 30 detik"],
  ["Sekar", "merevisi 1 naskah: klaim terlalu berlebihan"],
  ["Aiza", "mengirim pengingat ke 12 calon pembeli yang diam 2 hari"],
  ["Dimas", "selesai merender video AI Twin"],
  ["Landing Page", "menyiapkan halaman produk untuk iklan baru"],
];

const START = [42, 66, 30, 54, 78, 48];

export function Avatar({ name, color, size }: { name: string; color: string; size?: number }) {
  const initials = name.startsWith("Karyawan ")
    ? name.replace("Karyawan ", "").split(" ").map((w) => w[0]).join("").slice(0, 2)
    : name.startsWith("Konsultan") ? "K" : name[0];
  return (
    <span className="av" aria-hidden="true" style={{ background: color, ...(size ? { width: size, height: size } : {}) }}>
      {initials}
    </span>
  );
}

export function Office() {
  const [widths, setWidths] = useState(START);
  const [k, setK] = useState(0);
  const [approved, setApproved] = useState(false);

  useEffect(() => {
    const a = setInterval(() => setWidths((w) => w.map((x) => (x + 8 + Math.random() * 14 > 100 ? 12 : x + 8 + Math.random() * 14))), 1800);
    const b = setInterval(() => setK((x) => x + 1), 2600);
    return () => { clearInterval(a); clearInterval(b); };
  }, []);

  const e1 = EVENTS[k % EVENTS.length];
  const e2 = EVENTS[(k + 1) % EVENTS.length];

  return (
    <div className="office" aria-label="Contoh kantor karyawan AI yang sedang bekerja">
      <div className="ohead">
        <i className="dot" /><i className="dot" /><i className="dot" />
        <span className="t">Kantor tim AI · contoh workspace</span>
        <span className="live"><i />sedang bekerja</span>
      </div>
      <div className="rooms">
        {ROOMS.map(([room, desks], r) => (
          <div className="room" key={room}>
            <h4>{room}</h4>
            {desks.map((d, j) => {
              const m = byId(d.id)!;
              const w = widths[r * 2 + j];
              return (
                <div className="desk" key={d.id}>
                  <Avatar name={m.name} color={m.color} />
                  <div><b>{m.name.replace("Karyawan ", "")}</b><span>{d.doing}</span></div>
                  <div className="bar"><i style={{ width: `${w}%` }} /></div>
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <div className="feed" aria-live="polite">
        {[e1, e2].map(([who, what], n) => (
          <div key={`${k}-${n}`}><b>{who}</b><span>{what}</span></div>
        ))}
      </div>
      <div className="approve">
        <span>
          {approved
            ? <><b>3 naskah</b> disetujui dan dikirim ke Dimas untuk produksi</>
            : <><b>3 naskah</b> lolos cek kualitas, menunggu persetujuan Anda</>}
        </span>
        <button type="button" onClick={() => setApproved(true)} disabled={approved}>{approved ? "Disetujui" : "Setujui"}</button>
      </div>
    </div>
  );
}
