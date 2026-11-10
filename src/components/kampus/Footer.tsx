"use client";

import { MessageCircle } from "lucide-react";
import { waLink } from "@/lib/kampus/wa-export";

const EXPLORE_LINKS = [
  { href: "#katalog", label: "Katalog" },
  { href: "#faq", label: "FAQ" },
  { href: "#konsultasi", label: "Konsultasi" }
];

const HELP_LINKS = [
  { href: "#faq", label: "Cara pakai asisten AI" },
  { href: "#konsultasi", label: "Formulir konsultasi" }
];

export default function Footer() {
  return (
    <footer
      className="mt-auto bg-ink text-white"
      style={{ paddingBottom: "max(1.25rem, env(safe-area-inset-bottom))" }}
    >
      <div className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6">
        <div className="grid gap-10 md:grid-cols-[1.6fr_1fr_1fr]">
          <div>
            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/assets/logo.svg"
                alt="Logo Perkuliahan Karyawan"
                className="size-10 rounded-xl object-cover"
              />
              <p className="text-lg font-extrabold">Perkuliahan Karyawan</p>
            </div>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-white/70">
              Katalog kampus dan program studi dengan asisten AI berbasis data katalog. Konsultasi lanjutan melalui
              WhatsApp Faisal.
            </p>
          </div>

          <div>
            <p className="text-sm font-bold uppercase tracking-wide text-white/50">Jelajahi</p>
            <ul className="mt-3 space-y-2 text-sm">
              {EXPLORE_LINKS.map((link) => (
                <li key={link.href}>
                  <a href={link.href} className="text-white/80 hover:text-highlight">
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <p className="text-sm font-bold uppercase tracking-wide text-white/50">Bantuan</p>
            <ul className="mt-3 space-y-2 text-sm">
              <li>
                <a
                  href={waLink("Halo Faisal, saya ingin bertanya.")}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-white/80 hover:text-highlight"
                >
                  <MessageCircle className="size-3.5" aria-hidden="true" />
                  Chat Faisal
                </a>
              </li>
              {HELP_LINKS.map((link) => (
                <li key={link.href}>
                  <a href={link.href} className="text-white/80 hover:text-highlight">
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col justify-between gap-2 border-t border-white/10 pt-5 text-sm text-white/60 sm:flex-row">
          <span>© 2026 Perkuliahan Karyawan — informasi program dapat berubah, konfirmasi sebelum mendaftar.</span>
          <span>PWA — bisa dipasang ke layar utama HP</span>
        </div>
      </div>
    </footer>
  );
}
