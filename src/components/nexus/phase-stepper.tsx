'use client'

import { Check, CircleDashed, Loader2 } from 'lucide-react'
import { useNexus } from '@/lib/store'
import { MODE_PHASES, PHASES } from '@/lib/phases'
import { AGENT_MAP } from '@/lib/agents'
import type { PhaseId } from '@/lib/types'

export function PhaseStepper() {
  const mission = useNexus((s) => s.mission)
  const settingsMode = useNexus((s) => s.settings.mode)
  const mode = mission?.mode ?? settingsMode
  const phases = MODE_PHASES[mode]

  const stateOf = (p: PhaseId, i: number): 'done' | 'active' | 'pending' => {
    if (!mission) return 'pending'
    if (mission.status !== 'running') return mission.phaseIndex > i || mission.status === 'completed' ? 'done' : mission.phaseIndex === i ? 'done' : 'pending'
    if (i < mission.phaseIndex) return 'done'
    if (i === mission.phaseIndex) return mission.currentPhase === p ? 'active' : 'done'
    return 'pending'
  }

  return (
    <nav aria-label="Mission phases" className="nexus-scroll overflow-x-auto overscroll-x-contain rounded-xl border border-zinc-800 bg-zinc-900/50 px-3 py-2.5">
      <ol className="flex flex-wrap items-center gap-1 sm:flex-nowrap sm:min-w-max">
        {phases.map((p, i) => {
          const def = PHASES[p]
          const st = stateOf(p, i)
          return (
            <li key={p} className="flex items-center gap-1">
              {i > 0 && <span className="mx-0.5 h-px w-4 bg-zinc-700 sm:w-6" aria-hidden />}
              <div
                className={`flex items-center gap-1.5 rounded-md border px-2 py-1 font-mono text-[10px] tracking-widest ${
                  st === 'active'
                    ? 'border-amber-400/60 bg-amber-400/10 text-amber-300'
                    : st === 'done'
                      ? 'border-emerald-400/30 bg-emerald-400/5 text-emerald-400/90'
                      : 'border-zinc-800 bg-zinc-950/60 text-zinc-600'
                }`}
                title={`${def.desc} — ${AGENT_MAP[def.agent].codename}`}
              >
                {st === 'active' ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : st === 'done' ? (
                  <Check className="h-3 w-3" />
                ) : (
                  <CircleDashed className="h-3 w-3" />
                )}
                {def.label}
                <span className="hidden text-zinc-600 sm:inline">·{AGENT_MAP[def.agent].codename}</span>
              </div>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
