"use client";

import { ChevronDown } from "lucide-react";

const FAQ_ITEMS: Array<{ question: string; answer: string }> = [
  {
    question: "Dari mana data katalog ini berasal?",
    answer:
      "Data kampus dan program studi dikumpulkan dari direktori pendidikan daring dan disajikan sebagaimana adanya. Informasi program dapat berubah, jadi selalu konfirmasi ke kampus sebelum mendaftar. Untuk bantuan memilih, hubungi Faisal melalui WhatsApp."
  },
  {
    question: "Apakah ada info biaya kuliah atau beasiswa?",
    answer:
      "Belum. Katalog ini berfokus pada nama kampus, wilayah, dan program studi. Rincian biaya, beasiswa, dan jadwal penerimaan lebih tepat ditanyakan langsung saat konsultasi — atau konfirmasi ke kampus pilihanmu."
  },
  {
    question: "Bagaimana cara membandingkan kampus?",
    answer:
      "Tekan tombol Bandingkan pada kartu kampus (hingga 4 kampus), lalu buka panel perbandingan di bawah layar untuk melihat wilayah, jumlah program, dan contoh program studi secara berdampingan."
  },
  {
    question: "Apa itu Asisten AI di situs ini?",
    answer:
      "Asisten AI menjawab berdasarkan isi katalog, bukan pendapat pribadi. Jika informasi belum tersedia, asisten akan mengatakannya dengan jujur dan menawarkan konsultasi WhatsApp. Riwayat percakapan tersimpan lokal di perangkatmu."
  },
  {
    question: "Bisakah situs ini dipasang di HP?",
    answer:
      "Ya. Situs ini PWA: buka menu browser lalu pilih Tambahkan ke layar utama agar terasa seperti aplikasi. Halaman yang pernah dibuka tetap tersedia saat jaringan lambat."
  },
  {
    question: "Bagaimana cara memulai konsultasi ke Faisal?",
    answer:
      "Tekan tombol Mulai konsultasi di mana saja, isi nama, domisili, dan pilihan kampus (boleh dikosongkan). WhatsApp terbuka dengan draf pesan yang sudah terisi — kamu bisa membaca dan mengeditnya dulu, lalu tinggal menekan kirim. Tidak ada pesan yang dikirim otomatis."
  }
];

export default function FaqSection() {
  return (
    <section id="faq" className="scroll-mt-24 py-14 md:py-20">
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        <span className="inline-block rounded-full bg-accent-soft px-3 py-1 text-sm font-bold text-accent-strong">
          FAQ
        </span>
        <h2 className="mt-3 text-3xl font-extrabold tracking-tight md:text-4xl">
          Pertanyaan yang sering diajukan
        </h2>
        <p className="mt-2 max-w-2xl leading-relaxed text-muted">
          Yang paling sering ditanyakan pengunjung. Untuk hal lain, tanya Asisten AI atau langsung chat Faisal.
        </p>

        <div className="mt-8 max-w-3xl space-y-3">
          {FAQ_ITEMS.map((item) => (
            <details key={item.question} className="group overflow-hidden rounded-2xl border border-line bg-white">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 font-bold [&::-webkit-details-marker]:hidden">
                {item.question}
                <ChevronDown
                  className="size-5 shrink-0 text-muted transition-transform group-open:rotate-180"
                  aria-hidden="true"
                />
              </summary>
              <div className="px-5 pb-5 text-[16px] leading-relaxed text-muted">{item.answer}</div>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
