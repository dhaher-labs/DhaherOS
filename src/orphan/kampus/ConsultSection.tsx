"use client";

import { CheckCircle2, ClipboardList, Eye, Send } from "lucide-react";
import WhatsAppIcon from "./WhatsAppIcon";

const STEPS = [
  {
    icon: ClipboardList,
    title: "Isi formulir 30 detik",
    text: "Nama, domisili, dan pilihan kampus — atau kosongkan saja, Faisal bantu carikan rekomendasi."
  },
  {
    icon: Eye,
    title: "Draf terbuka di WhatsApp",
    text: "Pesan sudah tersusun rapi. Mau ditambah? Edit dulu, urusanmu tetap urusanmu."
  },
  {
    icon: Send,
    title: "Tekan kirim",
    text: "Faisal balas menjelaskan opsi kampus, jadwal kelas karyawan, dan langkah pendaftaran."
  }
];

const CHECKLIST_ITEMS = [
  "Rekomendasi kampus sesuai minat dan wilayah",
  "Perbandingan beberapa pilihan kampus",
  "Hal yang perlu dikonfirmasi ke kampus sebelum mendaftar",
  "Cara memakai katalog dan asisten AI"
];

const MOMENTS = [
  {
    src: "/assets/marketing/kelas-1.jpg",
    alt: "Mahasiswa mengangkat tangan saat sesi kelas",
    caption: "Sesi kelas sore — masih sempat tanya dosen sebelum pulang kerja"
  },
  {
    src: "/assets/marketing/kelas-2.jpg",
    alt: "Mahasiswi mengerjakan tugas dengan laptop di meja kerja",
    caption: "Tugas kuliah bisa dikerjakan di sela pekerjaan"
  },
  {
    src: "/assets/marketing/kelas-3.jpg",
    alt: "Mahasiswi berangkat kuliah membawa tas di area kampus",
    caption: "Berangkat kuliah setelah jam kerja — rutinitas yang bisa dijalani"
  },
  {
    src: "/assets/marketing/kelas-4.jpg",
    alt: "Wisudawan bertoga berpose bersama di depan gedung",
    caption: "Ujungnya sama: naik pangkat, tetap wisuda"
  }
];

type ConsultSectionProps = {
  onOpenConsult: () => void;
};

export default function ConsultSection({ onOpenConsult }: ConsultSectionProps) {
  return (
    <section id="konsultasi" className="scroll-mt-24 bg-surface py-14 md:py-20">
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        <span className="inline-block rounded-full bg-highlight px-3 py-1 text-sm font-bold text-ink">
          KONSULTASI
        </span>
        <h2 className="mt-3 text-3xl font-extrabold tracking-tight md:text-4xl">
          Mulai dari obrolan santai, bukan brosur.
        </h2>
        <p className="mt-2 max-w-2xl leading-relaxed text-muted">
          Ceritakan kondisimu — kerja shift, ada keluarga, domisili jauh. Faisal menyusun pilihan yang masuk akal untuk
          keseharianmu, bukan sekadar daftar kampus.
        </p>

        <div className="mt-8 grid gap-8 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="rounded-3xl border border-line bg-white p-6 md:p-8">
            <ol className="space-y-6">
              {STEPS.map((step, index) => (
                <li key={step.title} className="flex gap-4">
                  <div className="relative">
                    <span
                      aria-hidden="true"
                      className="grid size-11 shrink-0 place-items-center rounded-2xl bg-accent-soft text-accent-strong"
                    >
                      <step.icon className="size-5" aria-hidden="true" />
                    </span>
                    {index < STEPS.length - 1 ? (
                      <span
                        aria-hidden="true"
                        className="absolute left-1/2 top-11 h-6 w-px -translate-x-1/2 bg-line"
                      />
                    ) : null}
                  </div>
                  <div>
                    <p className="font-bold">
                      {index + 1}. {step.title}
                    </p>
                    <p className="mt-1 text-sm leading-relaxed text-muted">{step.text}</p>
                  </div>
                </li>
              ))}
            </ol>

            <button
              type="button"
              onClick={onOpenConsult}
              className="pressable mt-7 inline-flex h-13 w-full items-center justify-center gap-2 rounded-xl bg-wa py-3.5 font-extrabold text-white hover:brightness-95 sm:w-auto sm:px-8"
            >
              <WhatsAppIcon className="size-5" />
              Isi formulir konsultasi
            </button>
            <p className="mt-2 text-xs text-muted">
              WhatsApp terbuka dengan draf yang sudah terisi — kamu tetap yang menekan kirim.
            </p>
          </div>

          <div className="space-y-4">
            <div className="rounded-3xl bg-ink p-6 text-white">
              <div className="flex items-center gap-3">
                <span
                  aria-hidden="true"
                  className="grid size-12 shrink-0 place-items-center rounded-full bg-highlight font-extrabold text-ink"
                >
                  F
                </span>
                <div>
                  <p className="font-bold">Faisal</p>
                  <p className="text-sm text-white/70">Konselor kampus — siap bantu</p>
                </div>
              </div>
              <p className="mt-4 text-sm leading-relaxed text-white/80">
                Langsung chat untuk rekomendasi kampus, jalur masuk, dan pertanyaan seputar kuliah.
              </p>
              <button
                type="button"
                onClick={onOpenConsult}
                className="pressable mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-wa font-bold text-white hover:brightness-95"
              >
                <WhatsAppIcon className="size-4" />
                Chat langsung sekarang
              </button>
              <p className="mt-3 text-xs text-white/60">Jam layanan 08.00–21.00 WIB · balasan via WhatsApp</p>
            </div>

            <div className="rounded-3xl border border-line bg-white p-6">
              <h3 className="font-bold">Yang bisa kamu tanyakan</h3>
              <ul className="mt-3 space-y-2 text-sm text-muted">
                {CHECKLIST_ITEMS.map((item) => (
                  <li key={item} className="flex gap-2">
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-12">
          <div className="flex items-end justify-between gap-4">
            <h3 className="text-xl font-extrabold tracking-tight md:text-2xl">Seperti apa jalannya?</h3>
            <p className="hidden text-sm text-muted sm:block">Sehari-hari kelas karyawan, dari kelas sampai wisuda.</p>
          </div>
          <div className="hide-scrollbar -mx-4 mt-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
            {MOMENTS.map((moment) => (
              <figure
                key={moment.src}
                className="w-[85%] shrink-0 snap-start sm:w-[calc(50%-0.5rem)] lg:w-[calc(25%-0.75rem)]"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={moment.src}
                  alt={moment.alt}
                  loading="lazy"
                  className="aspect-[4/3] w-full rounded-2xl border border-line object-cover"
                />
                <figcaption className="mt-2 text-sm leading-snug text-muted">{moment.caption}</figcaption>
              </figure>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
