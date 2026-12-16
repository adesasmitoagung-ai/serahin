"use client";
import { useState } from "react";
import { CopyButton } from "@/components/copy-button";

export type PackageOutput = {
  title?: string;
  strategy?: {
    summary?: { goal?: string; audience_insight?: string; key_message?: string; why_now?: string };
    concepts?: { name: string; idea: string; why: string; sources?: string[] }[];
    recommended?: number;
    hooks?: { text: string; type: string; reason: string }[];
    needs?: string[];
  };
  script?: { hook: string; body: string[]; cta: string };
  scenes?: { index: number; seconds: number; visual: string; camera: string; voiceover: string; on_screen_text: string; sound: string; transition: string; image_prompt: string; sources?: string[] }[];
  voiceover?: { tone: string; pace: string; full_text: string };
  social?: { caption_instagram: string; caption_tiktok: string; youtube_title: string; youtube_description: string; hashtags: string[]; comment_prompt: string };
  sources?: { n: number; id: string; ref: string | null }[];
};

const TABS = [["strategi", "Strategi"], ["konsep", "3 konsep"], ["hook", "Hook"], ["naskah", "Naskah"], ["story", "Storyboard"], ["prompt", "Prompt visual"], ["vo", "Voice-over"], ["sosmed", "Paket sosmed"]] as const;

/** Delapan tab hasil paket. Tombol yang belum punya mesin tampil dengan label Belum aktif, tidak disembunyikan. */
export function IdeKontenHasil({ out, hookTypes }: { out: PackageOutput; hookTypes: Record<string, string> }) {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("strategi");
  const s = out.strategy ?? {};
  const scenes = out.scenes ?? [];
  const ends = scenes.reduce<number[]>((acc, x) => [...acc, (acc.at(-1) ?? 0) + x.seconds], []);
  const times = ends.map((e, i) => `${i ? ends[i - 1] : 0}–${e} dtk`);
  const scriptText = out.script ? [out.script.hook, ...out.script.body, out.script.cta].join("\n\n") : "";
  const socialText = out.social ? `${out.social.caption_instagram}\n\n${out.social.hashtags.map((h) => (h.startsWith("#") ? h : `#${h}`)).join(" ")}` : "";

  return (
    <div className="space-y-4">
      <nav aria-label="Bagian paket" className="flex flex-wrap gap-1 border-b border-[var(--brand-line)]">
        {TABS.map(([k, l]) => (
          <button key={k} type="button" onClick={() => setTab(k)} aria-current={tab === k ? "page" : undefined}
            className={`-mb-px border-b-2 px-3 py-2 text-sm ${tab === k ? "border-[var(--brand)] font-semibold text-[var(--brand)]" : "border-transparent text-[var(--ink-2)] hover:text-[var(--brand)]"}`}>
            {l}
          </button>
        ))}
      </nav>

      {tab === "strategi" && (
        <dl className="grid gap-3 sm:grid-cols-2">
          {([["Tujuan", s.summary?.goal], ["Yang dirasakan penonton", s.summary?.audience_insight], ["Pesan utama", s.summary?.key_message], ["Kenapa sekarang", s.summary?.why_now]] as const).map(([l, v]) => (
            <div key={l} className="rounded-xl border border-[var(--brand-line)] bg-white p-3"><dt className="text-xs font-semibold text-[var(--ink-3)]">{l}</dt><dd className="mt-1 text-sm">{v || "-"}</dd></div>
          ))}
          {!!s.needs?.length && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 sm:col-span-2">
              <b>Data yang belum ada di sumber:</b>
              <ul className="ml-5 list-disc">{s.needs.map((n) => <li key={n}>{n}</li>)}</ul>
            </div>
          )}
        </dl>
      )}

      {tab === "konsep" && (
        <div className="grid gap-3 lg:grid-cols-3">
          {(s.concepts ?? []).map((c, i) => (
            <article key={c.name} className={`rounded-xl border p-3 text-sm ${i === s.recommended ? "border-[var(--brand)] bg-[var(--brand-soft)]" : "border-[var(--brand-line)] bg-white"}`}>
              {i === s.recommended && <span className="badge mb-1">Dipakai untuk naskah</span>}
              <h3 className="font-semibold">{c.name}</h3>
              <p className="mt-1">{c.idea}</p>
              <p className="mt-2 text-xs text-[var(--ink-3)]">{c.why}</p>
              <p className="mt-1 text-xs text-[var(--ink-3)]">{c.sources?.length ? `Berdasar ${c.sources.length} potongan dokumen` : "Tanpa rujukan dokumen"}</p>
            </article>
          ))}
        </div>
      )}

      {tab === "hook" && (
        <ol className="space-y-2">
          {(s.hooks ?? []).map((h, i) => (
            <li key={h.text} className="flex flex-wrap items-start gap-3 rounded-xl border border-[var(--brand-line)] bg-white p-3 text-sm">
              <span className="font-semibold text-[var(--brand)]">{i + 1}</span>
              <span className="min-w-0 flex-1">
                <span className="font-semibold">{h.text}</span>
                <span className="block text-xs text-[var(--ink-3)]">{hookTypes[h.type] ?? h.type} · {h.reason}</span>
              </span>
              <CopyButton text={h.text} />
            </li>
          ))}
          <li className="text-xs text-[var(--ink-3)]">Alasan di atas adalah pertimbangan AI, bukan jaminan hasil tayang.</li>
        </ol>
      )}

      {tab === "naskah" && out.script && (
        <div className="space-y-3 text-sm">
          <p><b>Hook:</b> {out.script.hook}</p>
          {out.script.body.map((b, i) => <p key={i}>{b}</p>)}
          <p><b>Ajakan:</b> {out.script.cta}</p>
          <CopyButton text={scriptText} label="Salin naskah" />
        </div>
      )}

      {tab === "story" && (
        <ol className="space-y-3">
          {scenes.map((x, i) => (
            <li key={i} className="rounded-xl border border-[var(--brand-line)] bg-white p-3 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <b>Adegan {i + 1}</b><span className="text-xs text-[var(--ink-3)]">{times[i]}</span>
                {!x.sources?.length && <span className="text-xs text-[var(--ink-3)]">tanpa rujukan dokumen</span>}
                <button type="button" className="btn-ghost ml-auto !py-1 text-xs" disabled title="Belum aktif">Tulis ulang adegan · Belum aktif</button>
              </div>
              <dl className="mt-2 grid gap-x-4 gap-y-1 sm:grid-cols-2">
                {([["Visual", x.visual], ["Kamera", x.camera], ["Voice-over", x.voiceover], ["Teks layar", x.on_screen_text], ["Suara", x.sound], ["Transisi", x.transition]] as const).map(([l, v]) => (
                  <div key={l}><dt className="text-xs text-[var(--ink-3)]">{l}</dt><dd>{v || "-"}</dd></div>
                ))}
              </dl>
            </li>
          ))}
        </ol>
      )}

      {tab === "prompt" && (
        <ol className="space-y-2">
          {scenes.map((x, i) => (
            <li key={i} className="flex flex-wrap items-start gap-3 rounded-xl border border-[var(--brand-line)] bg-white p-3 text-sm">
              <b>Adegan {i + 1}</b>
              <code className="min-w-0 flex-1 whitespace-pre-wrap text-xs">{x.image_prompt}</code>
              <CopyButton text={x.image_prompt} />
            </li>
          ))}
          <li className="text-xs text-[var(--ink-3)]">Prompt ini belum dibuat jadi gambar atau video. Membuatnya memakai kredit gambar/video di Studio.</li>
        </ol>
      )}

      {tab === "vo" && out.voiceover && (
        <div className="space-y-2 text-sm">
          <p><b>Nada:</b> {out.voiceover.tone} · <b>Tempo:</b> {out.voiceover.pace}</p>
          <p className="whitespace-pre-wrap rounded-xl border border-[var(--brand-line)] bg-white p-3">{out.voiceover.full_text}</p>
          <CopyButton text={out.voiceover.full_text} label="Salin voice-over" />
        </div>
      )}

      {tab === "sosmed" && out.social && (
        <div className="grid gap-3 text-sm lg:grid-cols-2">
          {([["Caption Instagram", out.social.caption_instagram], ["Caption TikTok", out.social.caption_tiktok], ["Judul YouTube Shorts", out.social.youtube_title], ["Deskripsi YouTube", out.social.youtube_description], ["Pancingan komentar", out.social.comment_prompt], ["Hashtag", out.social.hashtags.join(" ")]] as const).map(([l, v]) => (
            <div key={l} className="rounded-xl border border-[var(--brand-line)] bg-white p-3">
              <div className="flex items-center justify-between gap-2"><b>{l}</b><CopyButton text={v} /></div>
              <p className="mt-1 whitespace-pre-wrap">{v}</p>
            </div>
          ))}
          <div className="lg:col-span-2"><CopyButton text={socialText} label="Salin caption + hashtag" /></div>
        </div>
      )}
    </div>
  );
}
