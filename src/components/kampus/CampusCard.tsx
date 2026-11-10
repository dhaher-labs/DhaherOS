"use client";

import { Bookmark, BookmarkCheck, Eye, MapPin, Scale, Sparkles } from "lucide-react";
import { campusAsset } from "@/lib/kampus/campus-assets";
import type { Campus } from "@/lib/kampus/types";

const AVATAR_STYLES = [
  "bg-accent text-white",
  "bg-highlight text-ink",
  "bg-accent-strong text-white",
  "bg-accent-soft text-accent-strong"
];

function avatarStyle(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) {
    hash = (hash * 31 + id.charCodeAt(i)) % 9973;
  }
  return AVATAR_STYLES[hash % AVATAR_STYLES.length];
}

function initialsOf(name: string): string {
  const letters = name.replace(/[^A-Za-z]/g, "").slice(0, 2).toUpperCase();
  return letters || "KK";
}

type CampusCardProps = {
  campus: Campus;
  selected: boolean;
  saved: boolean;
  onToggleSelect: (id: string) => void;
  onToggleSave: (id: string) => void;
  onDetail: (campus: Campus) => void;
  onAskAI: (campus: Campus) => void;
};

export default function CampusCard({
  campus,
  selected,
  saved,
  onToggleSelect,
  onToggleSave,
  onDetail,
  onAskAI
}: CampusCardProps) {
  const programPreview = campus.programs
    .slice(0, 3)
    .map((program) => `${program.level} ${program.name}`)
    .join(" · ");
  const asset = campusAsset(campus.id);

  return (
    <article className="card-lift relative flex flex-col gap-4 rounded-2xl border border-line bg-white p-5">
      <div className="flex items-start gap-3 pr-16">
        {asset.logo ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={asset.logo}
            alt={`Logo ${campus.name}`}
            loading="lazy"
            className="size-12 shrink-0 rounded-xl border border-line bg-white object-contain p-1"
          />
        ) : (
          <div
            aria-hidden="true"
            className={`grid size-12 shrink-0 place-items-center rounded-xl text-lg font-extrabold ${avatarStyle(campus.id)}`}
          >
            {initialsOf(campus.name)}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <h3 className="line-clamp-2 font-bold leading-snug">{campus.name}</h3>
          <p className="mt-1 flex items-center gap-1 text-sm text-muted">
            <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
            {campus.region || "Wilayah tidak tercatat"}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onAskAI(campus)}
          aria-label={`Tanya AI tentang ${campus.name}`}
          className="pressable absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-accent-soft px-2.5 py-1 text-[11px] font-bold text-accent-strong hover:bg-highlight-soft"
        >
          <Sparkles className="size-3" aria-hidden="true" />
          Tanya AI
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-surface px-2.5 py-1 text-xs font-bold text-muted">
          {campus.programs.length} program
        </span>
        {campus.shortName ? (
          <span className="rounded-full bg-highlight px-2.5 py-1 text-xs font-bold text-ink">{campus.shortName}</span>
        ) : null}
      </div>

      {programPreview ? (
        <p className="line-clamp-2 text-sm leading-relaxed text-muted">{programPreview}</p>
      ) : (
        <p className="text-sm text-muted">Belum ada program tercatat.</p>
      )}

      <div className="mt-auto grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => onDetail(campus)}
          className="pressable flex items-center justify-center gap-1 rounded-xl bg-surface py-2.5 text-sm font-bold hover:bg-accent-soft"
        >
          <Eye className="size-4" aria-hidden="true" />
          Detail
        </button>
        <button
          type="button"
          onClick={() => onToggleSelect(campus.id)}
          aria-pressed={selected}
          className={`pressable flex items-center justify-center gap-1 rounded-xl py-2.5 text-sm font-bold ${
            selected ? "bg-accent text-white" : "border border-line bg-white hover:border-accent"
          }`}
        >
          <Scale className="size-4" aria-hidden="true" />
          Bandingkan
        </button>
        <button
          type="button"
          onClick={() => onToggleSave(campus.id)}
          aria-label={saved ? `Hapus ${campus.name} dari simpanan` : `Simpan ${campus.name}`}
          aria-pressed={saved}
          className={`pressable flex items-center justify-center rounded-xl py-2.5 text-sm font-bold ${
            saved ? "bg-highlight text-ink" : "border border-line bg-white hover:border-accent"
          }`}
        >
          {saved ? <BookmarkCheck className="size-4" aria-hidden="true" /> : <Bookmark className="size-4" aria-hidden="true" />}
        </button>
      </div>
    </article>
  );
}
