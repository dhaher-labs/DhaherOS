"use client";

import { Scale, Trash2, X } from "lucide-react";
import type { Campus } from "@/lib/kampus/types";

function trayInitial(campus: Campus): string {
  if (campus.shortName) return campus.shortName.slice(0, 2).toUpperCase();
  return campus.name.replace(/[^A-Za-z]/g, "").slice(0, 2).toUpperCase() || "KK";
}

type CompareTrayProps = {
  campuses: Campus[];
  onOpen: () => void;
  onRemove: (id: string) => void;
  onClear: () => void;
};

export default function CompareTray({ campuses, onOpen, onRemove, onClear }: CompareTrayProps) {
  if (campuses.length === 0) return null;

  return (
    <div className="fixed bottom-4 left-4 right-20 z-30 sm:left-1/2 sm:right-auto sm:-translate-x-1/2">
      <div className="flex max-w-full items-center gap-3 rounded-2xl bg-ink px-4 py-3 text-white shadow-2xl">
        <span className="whitespace-nowrap text-sm font-bold">{campuses.length}/4 dipilih</span>

        <div className="flex -space-x-2">
          {campuses.map((campus) => (
            <span key={campus.id} className="relative">
              <span
                aria-hidden="true"
                className="grid size-8 place-items-center rounded-full border-2 border-ink bg-accent text-[11px] font-extrabold"
              >
                {trayInitial(campus)}
              </span>
              <button
                type="button"
                onClick={() => onRemove(campus.id)}
                aria-label={`Hapus ${campus.name} dari perbandingan`}
                className="pressable absolute -right-1 -top-1 grid size-4 place-items-center rounded-full bg-highlight text-ink"
              >
                <X className="size-2.5" aria-hidden="true" />
              </button>
            </span>
          ))}
        </div>

        <button
          type="button"
          onClick={onOpen}
          disabled={campuses.length < 2}
          className="pressable inline-flex h-10 items-center gap-1.5 rounded-xl bg-highlight px-4 text-sm font-extrabold text-ink disabled:opacity-50"
        >
          <Scale className="size-4" aria-hidden="true" />
          Bandingkan
        </button>

        <button
          type="button"
          onClick={onClear}
          aria-label="Bersihkan perbandingan"
          className="pressable grid size-8 shrink-0 place-items-center rounded-full text-white/70 hover:text-white"
        >
          <Trash2 className="size-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
