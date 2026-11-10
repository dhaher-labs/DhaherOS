"use client";

import { Fragment, useEffect, useRef } from "react";
import { MessageCircle, X } from "lucide-react";
import { waLink } from "@/lib/kampus/wa-export";
import { campusAsset } from "@/lib/kampus/campus-assets";
import type { Campus } from "@/lib/kampus/types";

type CompareDialogProps = {
  open: boolean;
  campuses: Campus[];
  onClose: () => void;
  onRemove: (id: string) => void;
};

function uniqueSorted(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b, "id"));
}

function initialsOf(campus: Campus): string {
  if (campus.shortName) return campus.shortName.slice(0, 2).toUpperCase();
  return campus.name.replace(/[^A-Za-z]/g, "").slice(0, 2).toUpperCase() || "KK";
}

const ROW_HEAD_CLASS = "border-b border-line p-3 align-top text-sm font-semibold text-muted";

export default function CompareDialog({ open, campuses, onClose, onRemove }: CompareDialogProps) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const active = open && campuses.length >= 2;

  useEffect(() => {
    if (!active) return;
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
  }, [active, onClose]);

  if (!active) return null;

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-end bg-ink/40 p-0 backdrop-blur-sm sm:place-items-center sm:p-6"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Perbandingan kampus"
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-white sm:max-w-3xl sm:rounded-3xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-line p-5">
          <h3 className="text-lg font-extrabold tracking-tight">Perbandingan Kampus</h3>
          <button
            type="button"
            ref={closeButtonRef}
            onClick={onClose}
            aria-label="Tutup perbandingan"
            className="pressable grid size-10 shrink-0 place-items-center rounded-xl border border-line hover:bg-surface"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>

        <div className="scroll-slim flex-1 overflow-auto p-5">
          <table className="w-full min-w-[560px] border-collapse text-left">
            <thead>
              <tr>
                <th scope="col" className="w-32 border-b border-line p-3">
                  <span className="sr-only">Aspek</span>
                </th>
                {campuses.map((campus) => {
                  const asset = campusAsset(campus.id);
                  return (
                    <th key={campus.id} scope="col" className="border-b border-line p-3 align-top">
                      <div className="flex items-center gap-2">
                        {asset.logo ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={asset.logo}
                            alt={`Logo ${campus.name}`}
                            className="size-8 shrink-0 rounded-lg border border-line bg-white object-contain p-0.5"
                          />
                        ) : (
                          <span
                            aria-hidden="true"
                            className="grid size-8 shrink-0 place-items-center rounded-full bg-accent text-[11px] font-extrabold text-white"
                          >
                            {initialsOf(campus)}
                          </span>
                        )}
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-bold">{campus.shortName || campus.name}</span>
                          <span className="block line-clamp-1 truncate text-[11px] text-muted">{campus.name}</span>
                        </span>
                      </div>
                    </th>
                  );
                })}
                <th scope="col" aria-hidden="true" className="border-b border-line p-3" />
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row" className={ROW_HEAD_CLASS}>
                  Wilayah
                </th>
                {campuses.map((campus) => (
                  <td key={campus.id} className="border-b border-line p-3 align-top text-sm">
                    {campus.region || "Tidak tercatat"}
                  </td>
                ))}
                <td aria-hidden="true" className="border-b border-line" />
              </tr>
              <tr>
                <th scope="row" className={ROW_HEAD_CLASS}>
                  Jumlah program
                </th>
                {campuses.map((campus) => (
                  <td key={campus.id} className="border-b border-line p-3 align-top text-sm">
                    <span className="font-extrabold">{campus.programs.length}</span>
                  </td>
                ))}
                <td aria-hidden="true" className="border-b border-line" />
              </tr>
              <tr>
                <th scope="row" className={ROW_HEAD_CLASS}>
                  Contoh program studi
                </th>
                {campuses.map((campus) => (
                  <td key={campus.id} className="border-b border-line p-3 align-top text-sm text-muted">
                    {campus.programs.length > 0 ? (
                      campus.programs.slice(0, 3).map((program, index) => (
                        <Fragment key={program.id}>
                          {index > 0 ? <br /> : null}
                          {`${program.level} ${program.name}`}
                        </Fragment>
                      ))
                    ) : (
                      "Tidak tercatat"
                    )}
                  </td>
                ))}
                <td aria-hidden="true" className="border-b border-line" />
              </tr>
              <tr>
                <th scope="row" className={ROW_HEAD_CLASS}>
                  Jenis program
                </th>
                {campuses.map((campus) => {
                  const types = uniqueSorted(campus.programs.flatMap((program) => program.programTypes));
                  return (
                    <td key={campus.id} className="border-b border-line p-3 align-top">
                      {types.length > 0 ? (
                        <span className="flex flex-wrap gap-1">
                          {types.map((type) => (
                            <span
                              key={type}
                              className="rounded-full bg-surface px-2 py-0.5 text-xs font-semibold text-muted"
                            >
                              {type}
                            </span>
                          ))}
                        </span>
                      ) : (
                        <span className="text-sm text-muted">Tidak tercatat</span>
                      )}
                    </td>
                  );
                })}
                <td aria-hidden="true" className="border-b border-line" />
              </tr>
              <tr>
                <th scope="row" className={ROW_HEAD_CLASS}>
                  Mode belajar
                </th>
                {campuses.map((campus) => {
                  const modes = uniqueSorted(campus.programs.flatMap((program) => program.learningModes));
                  return (
                    <td key={campus.id} className="border-b border-line p-3 align-top text-sm text-muted">
                      {modes.length > 0 ? modes.join(", ") : "Tidak tercatat"}
                    </td>
                  );
                })}
                <td aria-hidden="true" className="border-b border-line" />
              </tr>
              <tr>
                <th scope="row" className="p-3 align-top text-sm font-semibold text-muted">
                  Konsultasi
                </th>
                {campuses.map((campus) => (
                  <td key={campus.id} className="p-3 align-top">
                    <div className="flex items-center gap-2">
                      <a
                        href={waLink(`Halo Faisal, saya tertarik dengan ${campus.name}. Boleh minta info?`)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="pressable inline-flex items-center gap-1 rounded-lg bg-wa px-3 py-2 text-xs font-bold text-white hover:brightness-95"
                      >
                        <MessageCircle className="size-3" aria-hidden="true" />
                        Tanya Faisal
                      </a>
                      <button
                        type="button"
                        onClick={() => onRemove(campus.id)}
                        aria-label={`Hapus ${campus.name}`}
                        className="pressable inline-flex items-center justify-center rounded-full text-muted hover:text-accent-strong"
                      >
                        <X className="size-3" aria-hidden="true" />
                      </button>
                    </div>
                  </td>
                ))}
                <td aria-hidden="true" />
              </tr>
            </tbody>
          </table>

          <p className="mt-4 text-xs leading-relaxed text-muted">
            Perbandingan hanya menampilkan data yang tercantum di katalog — bukan penilaian kualitas atau peringkat.
          </p>
        </div>
      </div>
    </div>
  );
}
