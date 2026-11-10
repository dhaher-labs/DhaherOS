"use client";

import { useEffect, useRef, useState } from "react";
import { Menu, Sparkles, X } from "lucide-react";

const NAV_LINKS = [
  { href: "#katalog", label: "Katalog" },
  { href: "#faq", label: "FAQ" },
  { href: "#konsultasi", label: "Konsultasi" }
];

export default function Navbar({
  onOpenChat,
  onOpenConsult
}: {
  onOpenChat: () => void;
  onOpenConsult: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("keydown", onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [menuOpen]);

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-line bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-4 md:h-20 sm:px-6">
          <a href="#" className="pressable flex items-center gap-3 text-ink" aria-label="Perkuliahan Karyawan — kembali ke atas">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/assets/logo.svg"
              alt="Logo Perkuliahan Karyawan"
              className="size-10 rounded-xl object-cover md:size-11"
            />
            <span className="min-w-0">
              <span className="block truncate font-extrabold leading-tight">Perkuliahan Karyawan</span>
              <span className="block truncate text-xs text-muted">Kelas karyawan · Eksekutif · Reguler — katalog &amp; panduan</span>
            </span>
          </a>

          <nav className="hidden gap-7 font-medium md:flex" aria-label="Navigasi utama">
            {NAV_LINKS.map((link) => (
              <a key={link.href} href={link.href} className="pressable text-ink hover:text-accent-strong">
                {link.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenChat}
              className="pressable hidden items-center gap-2 whitespace-nowrap rounded-xl bg-accent-soft px-3 py-2.5 font-bold text-accent-strong hover:bg-highlight-soft sm:inline-flex sm:px-4"
            >
              <Sparkles className="size-4" aria-hidden="true" />
              Asisten AI
            </button>
            <button
              type="button"
              onClick={onOpenConsult}
              className="pressable hidden rounded-xl bg-accent px-4 py-2.5 font-bold text-white hover:bg-accent-strong sm:inline-flex"
            >
              Konsultasi
            </button>
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label="Buka menu"
              aria-expanded={menuOpen}
              className="pressable grid size-10 place-items-center rounded-xl border border-line text-ink md:hidden"
            >
              <Menu className="size-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      {menuOpen ? (
        <div className="fixed inset-0 z-50 flex flex-col bg-white" role="dialog" aria-modal="true" aria-label="Menu navigasi">
          <div className="flex h-16 items-center justify-between border-b border-line px-4 sm:px-6">
            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/assets/logo.svg"
                alt="Logo Perkuliahan Karyawan"
                className="size-10 rounded-xl object-cover"
              />
              <p className="font-extrabold leading-tight">Perkuliahan Karyawan</p>
            </div>
            <button
              type="button"
              ref={closeRef}
              onClick={() => setMenuOpen(false)}
              aria-label="Tutup menu"
              className="pressable grid size-10 place-items-center rounded-xl border border-line"
            >
              <X className="size-5" aria-hidden="true" />
            </button>
          </div>

          <nav className="flex flex-1 flex-col gap-1 px-6 py-6 sm:px-6" aria-label="Navigasi seluler">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setMenuOpen(false)}
                className="pressable border-b border-line py-3 text-2xl font-extrabold tracking-tight text-ink hover:text-accent-strong"
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="mt-auto flex flex-col gap-3 p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-6">
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onOpenConsult();
              }}
              className="pressable inline-flex h-12 w-full items-center justify-center rounded-xl bg-accent font-bold text-white hover:bg-accent-strong"
            >
              Mulai Konsultasi Gratis
            </button>
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onOpenChat();
              }}
              className="pressable inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl border-2 border-accent font-bold text-accent-strong hover:bg-accent-soft"
            >
              <Sparkles className="size-4" aria-hidden="true" />
              Tanya Asisten AI
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}
