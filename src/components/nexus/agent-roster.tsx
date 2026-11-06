'use client'

import { Users } from 'lucide-react'
import { useNexus } from '@/lib/store'
import { AGENTS } from '@/lib/agents'
import { PHASES } from '@/lib/phases'
import { AGENT_ICONS } from './agent-icon'

export function AgentRoster() {
  const weights = useNexus((s) => s.weights)
  const mission = useNexus((s) => s.mission)
  const activeAgent = mission?.status === 'running' && mission.currentPhase ? PHASES[mission.currentPhase].agent : null

  return (
    <section aria-label="Agent roster" className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4">
      <h2 className="mb-3 flex items-center gap-2 font-mono text-xs font-bold tracking-[0.2em] text-zinc-300">
        <Users className="h-4 w-4 text-amber-400" /> RUNTIME SEATS
        <span className="ml-auto text-[10px] tracking-widest text-zinc-600">EXECUTION LAYER</span>
      </h2>

      <ul className="space-y-2">
        {AGENTS.map((a) => {
          const Icon = AGENT_ICONS[a.id]
          const w = weights[a.id] ?? 1
          const pct = Math.round(((w - 0.5) / 2) * 100)
          const active = activeAgent === a.id
          return (
            <li
              key={a.id}
              className={`rounded-lg border px-2.5 py-2 transition-colors ${
                active ? `${a.accent.border} ${a.accent.bg}` : 'border-zinc-800/80 bg-zinc-950/50'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span
                  className={`relative flex h-8 w-8 shrink-0 items-center justify-center rounded-md border ${a.accent.border} ${a.accent.bg}`}
                >
                  <Icon className={`h-4 w-4 ${a.accent.text}`} />
                  {active && (
                    <span className={`absolute -right-0.5 -top-0.5 h-2 w-2 animate-ping rounded-full ${a.accent.dot}`} />
                  )}
                  {active && <span className={`absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full ${a.accent.dot}`} />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className={`truncate font-mono text-[11.5px] font-bold tracking-wider ${a.accent.text}`}>
                      {a.codename}
                    </span>
                    {active && <span className={`shrink-0 font-mono text-[9px] tracking-widest ${a.accent.text}`}>ACTIVE</span>}
                  </div>
                  <div className="truncate text-[10.5px] text-zinc-500">{a.role}</div>
                </div>
              </div>
              <div className="mt-1.5 flex items-center gap-2">
                <div className="h-1 flex-1 overflow-hidden rounded bg-zinc-800">
                  <div className={`h-full rounded ${a.accent.bar}`} style={{ width: `${Math.max(4, pct)}%` }} />
                </div>
                <span className="w-9 text-right font-mono text-[9.5px] text-zinc-500">{w.toFixed(2)}</span>
              </div>
              <div className="mt-1 flex flex-wrap gap-1">
                {a.skills.map((s) => (
                  <span key={s} className="rounded bg-zinc-800/80 px-1.5 py-0.5 font-mono text-[9px] tracking-wider text-zinc-500">
                    {s}
                  </span>
                ))}
              </div>
            </li>
          )
        })}
      </ul>

      <p className="mt-3 text-[10px] leading-relaxed text-zinc-600">
        11 seat eksekusi DhaherOS — 595 role registry dipetakan ke seat ini (lihat ROLE REGISTRY). Weights drift ±0.02–0.06
        per mission (ATLAS-GIC). Range 0.50–2.50.
      </p>
    </section>
  )
}
