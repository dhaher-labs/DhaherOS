"use client";

import { Sparkles } from "lucide-react";
import WhatsAppIcon from "./WhatsAppIcon";

type CtaBandProps = {
  onOpenChat: () => void;
  onOpenConsult: () => void;
};

export default function CtaBand({ onOpenChat, onOpenConsult }: CtaBandProps) {
  return (
    <section className="py-6">
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        <div className="rounded-3xl bg-accent px-6 py-10 text-white md:px-12 md:py-14">
          <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
            <div>
              <h2 className="text-2xl font-extrabold tracking-tight md:text-3xl">
                Masih ragu pilih kampus? Wajar.
              </h2>
              <p className="mt-2 max-w-xl text-white/85">
                Obrolan lima menit dengan Faisal sering kali cukup untuk melihat jalan yang paling realistis —
                dijadwalkan kerja, biaya, sampai jalur masuk.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={onOpenConsult}
                className="pressable inline-flex h-12 items-center gap-2 rounded-xl bg-white px-6 font-extrabold text-accent-strong hover:bg-highlight hover:text-ink"
              >
                <WhatsAppIcon className="size-4" />
                Mulai konsultasi
              </button>
              <button
                type="button"
                onClick={onOpenChat}
                className="pressable inline-flex h-12 items-center gap-2 rounded-xl border-2 border-white/70 px-6 font-bold text-white hover:bg-white/10"
              >
                <Sparkles className="size-4" aria-hidden="true" />
                Tanya Asisten AI
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
