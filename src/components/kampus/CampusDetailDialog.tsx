"use client";

import { useEffect, useRef } from "react";
import { Sparkles, X } from "lucide-react";
import { campusAsset } from "@/lib/kampus/campus-assets";
import type { Campus } from "@/lib/kampus/types";
import WhatsAppIcon from "./WhatsAppIcon";

type CampusDetailDialogProps = {
  campus: Campus | null;
  onClose: () => void;
  onAskAI: (campus: Campus) => void;
  /** Buka formulir konsultasi dengan kampus ini terisi. */
  onConsult: (campus: Campus) => void;
};

export default function CampusDetailDialog({ campus, onClose, onAskAI, onConsult }: CampusDetailDialogProps) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!campus) return;
    closeButtonRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [campus, onClose]);

  if (!campus) return null;

  const asset = campusAsset(campus.id);
  const monogram = campus.shortName
    ? campus.shortName.slice(0, 3).toUpperCase()
    : campus.name.slice(0, 2).toUpperCase();

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-end bg-ink/40 p-0 backdrop-blur-sm sm:place-items-center sm:p-6"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={campus.name}
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-white sm:max-w-2xl sm:rounded-3xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-line p-5">
          <div className="flex min-w-0 items-center gap-3">
            {asset.logo ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={asset.logo}
                alt={`Logo ${campus.name}`}
                className="size-11 shrink-0 rounded-xl border border-line bg-white object-contain p-1"
              />
            ) : (
              <div
                aria-hidden="true"
                className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent-soft text-sm font-extrabold text-accent-strong"
              >
                {monogram}
              </div>
            )}
            <div className="min-w-0">
              <h3 className="truncate font-bold leading-snug">{campus.name}</h3>
              <p className="truncate text-sm text-muted">{campus.region || "Wilayah tidak tercatat"}</p>
            </div>
          </div>
          <button
            type="button"
            ref={closeButtonRef}
            onClick={onClose}
            aria-label="Tutup detail"
            className="pressable grid size-10 shrink-0 place-items-center rounded-xl border border-line hover:bg-surface"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>

        <div className="scroll-slim flex-1 space-y-5 overflow-y-auto p-5">
          {asset.photo ? (
            <figure>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={asset.photo}
                alt={`Foto kampus ${campus.name}`}
                loading="lazy"
                className="aspect-[16/9] w-full rounded-2xl border border-line object-cover"
              />
              <figcaption className="mt-1.5 text-[11px] text-muted">
                Foto kampus{asset.photoSource ? ` — sumber: ${asset.photoSource}` : ""}
              </figcaption>
            </figure>
          ) : (
            <div
              aria-hidden="true"
              className="flex aspect-[16/9] w-full items-center justify-center rounded-2xl border border-dashed border-line bg-surface"
            >
              <span className="text-3xl font-extrabold tracking-tight text-accent-strong/50">{monogram}</span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-surface p-4">
              <p className="text-xs font-bold text-muted">WILAYAH</p>
              <p className="mt-1 font-semibold">{campus.region || "Tidak tercatat"}</p>
            </div>
            <div className="rounded-xl bg-surface p-4">
              <p className="text-xs font-bold text-muted">ALAMAT</p>
              <p className="mt-1 font-semibold">{campus.address || "Tidak tercatat"}</p>
            </div>
          </div>

          <section>
            <h4 className="text-sm font-bold text-muted">PROGRAM STUDI ({campus.programs.length})</h4>
            {campus.programs.length > 0 ? (
              <div className="scroll-slim max-h-72 divide-y divide-line overflow-y-auto rounded-xl border border-line">
                {campus.programs.map((program) => (
                  <div key={program.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div className="min-w-0">
                      <p className="text-[15px] font-semibold">{program.name}</p>
                      <p className="mt-0.5 text-xs text-muted">
                        {program.level} · {program.programTypes.join(", ") || "Jenis tidak tercatat"} ·{" "}
                        {program.learningModes.join(", ") || "Mode tidak tercatat"}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-2 px-4 py-6 text-sm text-muted">Belum ada program tercatat di katalog.</p>
            )}
          </section>

          <p className="rounded-xl bg-highlight-soft p-4 text-sm leading-relaxed text-muted">
            Informasi program dapat berubah. Konfirmasi detail ke kampus atau konsultasi dengan Faisal sebelum
            mendaftar.
          </p>
        </div>

        <div className="flex flex-col gap-3 border-t border-line p-5 sm:flex-row">
          <button
            type="button"
            onClick={() => onConsult(campus)}
            className="pressable inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-wa font-bold text-white hover:brightness-95"
          >
            <WhatsAppIcon className="size-5" />
            Konsultasi WhatsApp
          </button>
          <button
            type="button"
            onClick={() => {
              onAskAI(campus);
              onClose();
            }}
            className="pressable inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-accent-soft font-bold text-accent-strong hover:bg-highlight-soft"
          >
            <Sparkles className="size-5" aria-hidden="true" />
            Tanya Asisten AI
          </button>
        </div>
      </div>
    </div>
  );
}
