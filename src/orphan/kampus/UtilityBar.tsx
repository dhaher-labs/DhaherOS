"use client";

import { MessageCircle } from "lucide-react";
import { waLink } from "@/lib/kampus/wa-export";

export default function UtilityBar() {
  return (
    <div className="bg-ink text-sm text-white">
      <div className="mx-auto flex h-10 w-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <a
          href={waLink("Halo Faisal, saya ingin bertanya tentang katalog kampus.")}
          target="_blank"
          rel="noopener noreferrer"
          className="pressable inline-flex items-center gap-2 font-medium text-white/90 hover:text-highlight"
        >
          <MessageCircle className="size-4 shrink-0" aria-hidden="true" />
          <span>
            Konsultasi gratis — Faisal{" "}
            <span className="hidden sm:inline">· +62 811-9003-4131</span>
          </span>
        </a>
        <div className="flex items-center gap-4">
          <span className="hidden text-white/70 sm:block">Jam layanan 08.00–21.00 WIB</span>
          <a href="#konsultasi" className="font-medium text-white underline underline-offset-2 hover:text-highlight">
            Formulir konsultasi
          </a>
        </div>
      </div>
    </div>
  );
}
