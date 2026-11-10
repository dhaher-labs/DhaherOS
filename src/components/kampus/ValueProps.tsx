"use client";

import { Scale, Search, Sparkles } from "lucide-react";
import WhatsAppIcon from "./WhatsAppIcon";

const VALUES = [
  {
    icon: Search,
    title: "67 kampus, 529 prodi",
    text: "Filter wilayah & jenjang — temukan kelas karyawan yang cocok dalam hitungan detik."
  },
  {
    icon: Scale,
    title: "Bandingkan 4 kampus",
    text: "Tabel ringkas dalam satu halaman. Berhenti buka-tutup sepuluh tab browser."
  },
  {
    icon: Sparkles,
    title: "Asisten AI katalog",
    text: "Jawaban berbasis data katalog — bukan janji manis tanpa dasar."
  },
  {
    icon: WhatsAppIcon,
    title: "Konsultasi gratis",
    text: "Langsung ke Faisal via WhatsApp. Tanpa akun, tanpa biaya, tanpa spam."
  }
];

export default function ValueProps() {
  return (
    <section aria-label="Keunggulan situs" className="py-10 md:py-12">
      <div className="mx-auto grid w-full max-w-6xl gap-4 px-4 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
        {VALUES.map((value) => (
          <div key={value.title} className="card-lift rounded-2xl border border-line bg-white p-5">
            <span
              aria-hidden="true"
              className="grid size-10 place-items-center rounded-xl bg-accent-soft text-accent-strong"
            >
              <value.icon className="size-5" aria-hidden="true" />
            </span>
            <p className="mt-3 font-extrabold tracking-tight">{value.title}</p>
            <p className="mt-1 text-sm leading-relaxed text-muted">{value.text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
