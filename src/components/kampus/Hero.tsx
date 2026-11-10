"use client";

import { ArrowDown, Scale, Search } from "lucide-react";
import type { Campus } from "@/lib/kampus/types";
import WhatsAppIcon from "./WhatsAppIcon";

const QUICK_CHIPS = ["Informatika", "Kesehatan", "Ekonomi & Bisnis", "Pendidikan", "Jakarta", "Kuliah Karyawan"];

type HeroProps = {
  query: string;
  onQueryChange: (v: string) => void;
  stats: { campuses: number; programs: number };
  onOpenConsult: (campus?: Campus | null) => void;
  interestedCampuses: Campus[];
};

export default function Hero({ query, onQueryChange, stats, onOpenConsult, interestedCampuses }: HeroProps) {
  return (
    <section className="pt-10 md:pt-16">
      <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 sm:px-6 lg:grid-cols-[1.05fr_0.95fr] lg:items-center">
        <div>
          <span className="inline-block rounded-full bg-highlight-soft px-3 py-1 text-sm font-bold text-accent-strong">
            {stats.campuses} kampus · {stats.programs} program studi
          </span>
          <h1 className="mt-4 text-balance text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl lg:text-[3.6rem]">
            Kerja tetap jalan, gelar tetap naik.
          </h1>
          <p className="mt-4 max-w-xl text-lg leading-relaxed text-muted">
            Kelas karyawan yang realistis untuk pekerja — jadwal sore/akhir pekan, kampus di kotamu. Cari, bandingkan
            sampai 4 pilihan, lalu tanya apa saja sebelum menandatangani apa pun.
          </p>

          <form
            className="mt-6 flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              document.getElementById("katalog")?.scrollIntoView({ behavior: "smooth" });
            }}
          >
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Cari kampus atau program studi"
                placeholder="Contoh: informatika, Jakarta, kuliah karyawan"
                className="card-lift h-14 w-full rounded-2xl border border-line bg-white pl-12 pr-4 text-[17px] outline-none focus:border-accent"
                value={query}
                onChange={(event) => onQueryChange(event.target.value)}
              />
            </div>
            <button
              type="submit"
              className="pressable rounded-2xl bg-accent px-6 font-bold text-white hover:bg-accent-strong"
            >
              Cari
            </button>
          </form>

          <div className="mt-4 flex flex-wrap gap-2">
            {QUICK_CHIPS.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => onQueryChange(chip)}
                className="pressable rounded-full border border-line bg-surface px-4 py-2 text-sm font-medium hover:border-accent hover:text-accent-strong"
              >
                {chip}
              </button>
            ))}
          </div>

          <div className="mt-8 flex flex-wrap gap-3">
            <a
              href="#katalog"
              className="pressable inline-flex h-12 items-center gap-2 rounded-xl bg-accent px-6 font-bold text-white hover:bg-accent-strong"
            >
              <ArrowDown className="size-4" aria-hidden="true" />
              Jelajahi katalog
            </a>
            <button
              type="button"
              onClick={() => onOpenConsult(interestedCampuses[0] ?? null)}
              className="pressable inline-flex h-12 items-center gap-2 rounded-xl bg-wa px-6 font-bold text-white hover:brightness-95"
            >
              <WhatsAppIcon className="size-4" />
              Mulai konsultasi
            </button>
          </div>
          <p className="mt-3 text-sm text-muted">
            Gratis, tanpa akun — konsultasi langsung dengan Faisal melalui WhatsApp, dibantu sampai pilihan jelas.
          </p>
        </div>

        <div className="relative">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/assets/marketing/hero.jpg"
            alt="Dosen mengajar di depan kelas dengan mahasiswa menyimak"
            className="card-lift aspect-[4/3] w-full rounded-3xl object-cover"
          />
          <div
            aria-hidden="true"
            className="absolute -bottom-5 left-5 hidden items-center gap-3 rounded-2xl border border-line bg-white p-4 shadow-lg sm:flex"
          >
            <span className="grid size-9 place-items-center rounded-full bg-accent text-white">
              <Scale className="size-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-bold">Bandingkan hingga 4 kampus</p>
              <p className="text-xs text-muted">Tabel ringkas, satu halaman yang sama</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
