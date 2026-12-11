import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = { title: "Tim Konten AI", description: "Pipeline konten multi-platform berbasis AI" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body className="antialiased">{children}</body>
    </html>
  );
}
