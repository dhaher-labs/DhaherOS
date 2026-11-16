"use client";

import { useEffect, useMemo, useState } from "react";
import { Search, SearchX, X } from "lucide-react";
import { filterCampuses } from "@/lib/kampus/catalog-utils";
import type { Campus } from "@/lib/kampus/types";
import CampusCard from "./CampusCard";

const PAGE_SIZE = 12;
const LEVEL_ORDER = ["D1", "D2", "D3", "D4", "S1", "S2", "S3", "Profesi", "Sp-1", "Sp-2"];

type CatalogSectionProps = {
  campuses: Campus[];
  query: string;
  onQueryChange: (v: string) => void;
  region: string;
  onRegionChange: (v: string) => void;
  level: string;
  onLevelChange: (v: string) => void;
  selectedIds: string[];
  onToggleSelect: (id: string) => void;
  savedIds: string[];
  onToggleSave: (id: string) => void;
  onDetail: (campus: Campus) => void;
  onAskAI: (campus: Campus) => void;
};

export default function CatalogSection({
  campuses,
  query,
  onQueryChange,
  region,
  onRegionChange,
  level,
  onLevelChange,
  selectedIds,
  onToggleSelect,
  savedIds,
  onToggleSave,
  onDetail,
  onAskAI
}: CatalogSectionProps) {
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const regions = useMemo(() => {
    const values = new Set<string>();
    for (const campus of campuses) {
      const value = campus.region.trim();
      if (value) values.add(value);
    }
    return [...values].sort((a, b) => a.localeCompare(b, "id"));
  }, [campuses]);

  const levels = useMemo(() => {
    const available = new Set<string>();
    for (const campus of campuses) {
      for (const program of campus.programs) {
        const value = program.level.trim();
        if (value) available.add(value);
      }
    }
    return LEVEL_ORDER.filter((item) => available.has(item));
  }, [campuses]);

  const filtered = useMemo(
    () => filterCampuses(campuses, query, region, level) as Campus[],
    [campuses, query, region, level]
  );

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [query, region, level]);

  const hasActiveFilter = Boolean(query.trim() || region || level);
  const shown = filtered.slice(0, visibleCount);

  return (
    <section id="katalog" className="scroll-mt-24 py-14 md:py-20">
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        <span className="inline-block rounded-full bg-accent-soft px-3 py-1 text-sm font-bold text-accent-strong">
          KATALOG
        </span>
        <h2 className="mt-3 text-3xl font-extrabold tracking-tight md:text-4xl">
          Jelajahi kampus &amp; program studi
        </h2>

        <div className="mt-6 flex flex-col gap-3 md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Cari di katalog"
              placeholder="Cari nama kampus, prodi, wilayah…"
              className="h-12 w-full rounded-xl border border-line bg-white pl-12 pr-4 outline-none focus:border-accent"
              value={query}
              onChange={(event) => onQueryChange(event.target.value)}
            />
          </div>
          <select
            aria-label="Filter wilayah"
            className="h-12 rounded-xl border border-line bg-white px-4 pr-8 font-medium outline-none focus:border-accent"
            value={region}
            onChange={(event) => onRegionChange(event.target.value)}
          >
            <option value="">Semua wilayah</option>
            {regions.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter jenjang"
            className="h-12 rounded-xl border border-line bg-white px-4 pr-8 font-medium outline-none focus:border-accent"
            value={level}
            onChange={(event) => onLevelChange(event.target.value)}
          >
            <option value="">Semua jenjang</option>
            {levels.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
          {hasActiveFilter ? (
            <button
              type="button"
              onClick={() => {
                onQueryChange("");
                onRegionChange("");
                onLevelChange("");
              }}
              className="pressable inline-flex items-center gap-1 self-start text-sm font-bold text-accent-strong underline underline-offset-2 md:self-auto"
            >
              <X className="size-3.5" aria-hidden="true" />
              Reset
            </button>
          ) : null}
        </div>

        <p className="mt-3 text-sm text-muted">
          {filtered.length} kampus ditampilkan dari {campuses.length} · informasi program dapat berubah
        </p>

        {filtered.length > 0 ? (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {shown.map((campus) => (
              <CampusCard
                key={campus.id}
                campus={campus}
                selected={selectedIds.includes(campus.id)}
                saved={savedIds.includes(campus.id)}
                onToggleSelect={onToggleSelect}
                onToggleSave={onToggleSave}
                onDetail={onDetail}
                onAskAI={onAskAI}
              />
            ))}
          </div>
        ) : (
          <div className="mt-6 rounded-2xl border border-dashed border-line p-10 text-center">
            <SearchX className="mx-auto size-8 text-muted" aria-hidden="true" />
            <p className="mt-3 font-bold">Tidak ada kampus yang cocok</p>
            <p className="mt-1 text-sm text-muted">Coba kata kunci lain atau kosongkan filter</p>
          </div>
        )}

        {filtered.length > visibleCount ? (
          <button
            type="button"
            onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
            className="pressable mt-6 w-full rounded-xl border border-line py-3 font-bold hover:border-accent"
          >
            Tampilkan lebih banyak ({filtered.length - visibleCount} lagi)
          </button>
        ) : null}
      </div>
    </section>
  );
}
