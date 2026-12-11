"use client";
export function PrintButton() {
  return <button type="button" onClick={() => window.print()} className="btn text-xs">Simpan PDF / cetak</button>;
}
