'use client'

import { useState } from 'react'
import {
  Building2,
  ChevronDown,
  ChevronRight,
  Compass,
  FolderGit2,
  User,
  type LucideIcon,
} from 'lucide-react'
import registryMeta from '@/data/dhaheros/registry.json'
import type { OSScale, RegistryMeta } from '@/lib/registry-types'

const META = registryMeta as unknown as RegistryMeta

const SCALE_ICONS: Record<OSScale, LucideIcon> = {
  personal: User,
  project: FolderGit2,
  institution: Building2,
}

const STATEMENT_LIMIT = 280
const STATEMENT = META.direction.statement
const ACTIVE_PHASE = META.roadmap.find((p) => p.status === 'active')

/** Truncate at ~max chars, preferring a word boundary. */
function shorten(text: string, max: number): string {
  if (text.length <= max) return text
  const slice = text.slice(0, max)
  const cut = slice.lastIndexOf(' ')
  return `${(cut > max / 2 ? slice.slice(0, cut) : slice).trimEnd()}…`
}

export function DirectionPanel() {
  const [expanded, setExpanded] = useState(false)
  const [decisionsOpen, setDecisionsOpen] = useState(false)
  const statementLong = STATEMENT.length > STATEMENT_LIMIT

  return (
    <section aria-label="DhaherOS direction" className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4">
      <h2 className="mb-3 flex items-center gap-2 font-mono text-xs font-bold tracking-[0.2em] text-zinc-300">
        <Compass className="h-4 w-4 text-amber-400" /> DHAHER-OS PIVOT
        <span className="ml-auto text-[10px] tracking-widest text-zinc-600">PLAN v1.5 · DL-37</span>
      </h2>

      {/* Direction statement */}
      <p className="text-[11px] leading-relaxed text-zinc-400">
        {statementLong && !expanded ? shorten(STATEMENT, STATEMENT_LIMIT) : STATEMENT}
      </p>
      {statementLong && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="mt-1 font-mono text-[10px] text-amber-400/90 transition-colors hover:text-amber-300"
        >
          {expanded ? 'tutup' : 'selengkapnya'}
        </button>
      )}

      {/* Three OS scales */}
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
        {META.direction.scales.map((scale) => {
          const Icon = SCALE_ICONS[scale.id]
          return (
            <div key={scale.id} className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-2.5">
              <div className="flex items-center gap-1.5">
                <Icon className="h-3.5 w-3.5 shrink-0 text-amber-400/80" />
                <span className="font-mono text-[11px] font-bold text-zinc-200">{scale.name}</span>
              </div>
              <p className="mt-1 text-[10px] leading-snug text-zinc-500">{scale.desc}</p>
            </div>
          )
        })}
      </div>

      {/* Roadmap strip */}
      <div className="mt-3 flex flex-wrap gap-1">
        {META.roadmap.map((phase) => {
          const active = phase.status === 'active'
          return (
            <span
              key={phase.id}
              className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[9px] tracking-wider ${
                active
                  ? 'border-amber-400/40 bg-amber-400/10 text-amber-300'
                  : 'border-zinc-800 bg-zinc-950/60 text-zinc-500'
              }`}
            >
              {active && <span className="h-1.5 w-1.5 rounded-full bg-amber-400 animate-pulse" />}
              {phase.id} {phase.name}
            </span>
          )
        })}
      </div>
      {ACTIVE_PHASE?.artifact && (
        <p className="mt-1.5 text-[10px] text-emerald-400/80">▸ BUKTI: {ACTIVE_PHASE.artifact}</p>
      )}
      {ACTIVE_PHASE && <p className="mt-1 text-[10px] text-zinc-500">GATE: {ACTIVE_PHASE.gate}</p>}

      {/* Open decisions */}
      <button
        type="button"
        onClick={() => setDecisionsOpen((v) => !v)}
        aria-expanded={decisionsOpen}
        className="mt-3 flex items-center gap-1 font-mono text-[10px] tracking-widest text-zinc-400 transition-colors hover:text-zinc-200"
      >
        {decisionsOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
        KEPUTUSAN OPEN ({META.direction.openDecisions.length})
      </button>
      {decisionsOpen && (
        <ul className="mt-1.5 space-y-1 text-[10px] leading-relaxed text-zinc-500">
          {META.direction.openDecisions.map((decision) => (
            <li key={decision}>· {decision}</li>
          ))}
        </ul>
      )}

      {/* Registry stats */}
      <p className="mt-3 font-mono text-[9px] tracking-widest text-zinc-600">
        {META.counts.roles} ROLES · {META.counts.divisions} DIVISI · {META.counts.domains} DOMAIN · {META.counts.seats}{' '}
        SEAT
      </p>
    </section>
  )
}
