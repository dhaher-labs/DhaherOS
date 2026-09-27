'use client'

import { useEffect, useState } from 'react'
import { Loader2, Rocket, Square, Zap } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/hooks/use-toast'
import { useNexus } from '@/lib/store'
import { MODE_INFO } from '@/lib/phases'
import { runMission, abortMission, isMissionRunning } from '@/lib/runner'
import type { MissionMode } from '@/lib/types'

export function MissionControl() {
  const { toast } = useToast()
  const settings = useNexus((s) => s.settings)
  const setSettings = useNexus((s) => s.setSettings)
  const lessons = useNexus((s) => s.lessons)
  const mission = useNexus((s) => s.mission)
  const [objective, setObjective] = useState('')
  const [elapsed, setElapsed] = useState(0)

  const running = mission?.status === 'running'

  useEffect(() => {
    if (!running || !mission) return
    const i = setInterval(() => setElapsed(Math.floor((Date.now() - mission.startedAt) / 1000)), 500)
    return () => clearInterval(i)
  }, [running, mission])

  useEffect(() => {
    if (isMissionRunning() && !running) abortMission()
  }, [running])

  const launch = () => {
    const obj = objective.trim()
    if (obj.length < 4) {
      toast({ title: 'OBJECTIVE REQUIRED', description: 'Tulis misi minimal 4 karakter sebelum launch.', variant: 'destructive' })
      return
    }
    if (isMissionRunning()) return
    toast({ title: 'MISSION LAUNCHED', description: `Mode ${settings.mode.toUpperCase()} — council deploying.` })
    void runMission(obj, settings.mode)
  }

  const mm = String(Math.floor(elapsed / 60)).padStart(2, '0')
  const ss = String(elapsed % 60).padStart(2, '0')

  return (
    <section
      aria-label="Mission control"
      className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4 shadow-[0_0_40px_-12px_rgba(251,191,36,0.15)]"
    >
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 className="flex items-center gap-2 font-mono text-xs font-bold tracking-[0.2em] text-zinc-300">
          <Zap className="h-4 w-4 text-amber-400" /> MISSION CONTROL
        </h2>
        {mission && (
          <span
            className={`ml-auto inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-[10px] tracking-widest ${
              running
                ? 'border-amber-400/40 bg-amber-400/10 text-amber-300'
                : mission.status === 'completed'
                  ? 'border-emerald-400/40 bg-emerald-400/10 text-emerald-300'
                  : mission.status === 'aborted'
                    ? 'border-zinc-600 bg-zinc-800 text-zinc-400'
                    : 'border-rose-400/40 bg-rose-400/10 text-rose-300'
            }`}
          >
            {running && <Loader2 className="h-3 w-3 animate-spin" />}
            {running ? `EXECUTING · ${mm}:${ss}` : mission.status.toUpperCase()}
          </span>
        )}
      </div>

      <Textarea
        value={objective}
        onChange={(e) => setObjective(e.target.value)}
        disabled={running}
        rows={3}
        aria-label="Mission objective"
        placeholder="Tuliskan misi — contoh: 'Riset pasar AI-agent Indonesia dan rekomendasikan positioning produk Q4' atau 'Analisis kelayakan ekspansi ke Surabaya'"
        className="resize-none border-zinc-800 bg-zinc-950/80 font-mono text-sm text-zinc-200 placeholder:text-zinc-600 focus-visible:ring-amber-400/40"
      />

      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup" aria-label="Mission mode">
        {MODE_INFO.map((m) => {
          const active = settings.mode === m.id
          return (
            <button
              key={m.id}
              role="radio"
              aria-checked={active}
              disabled={running}
              onClick={() => setSettings({ mode: m.id })}
              className={`rounded-lg border p-2.5 text-left transition-colors ${
                active
                  ? 'border-amber-400/60 bg-amber-400/10'
                  : 'border-zinc-800 bg-zinc-950/60 hover:border-zinc-700 hover:bg-zinc-900'
              } ${running ? 'cursor-not-allowed opacity-60' : ''}`}
            >
              <div className={`font-mono text-[11px] font-bold tracking-widest ${active ? 'text-amber-300' : 'text-zinc-300'}`}>
                {m.name}
              </div>
              <div className="mt-1 text-[11px] leading-snug text-zinc-500">{m.tagline}</div>
              <div className="mt-1 font-mono text-[10px] text-zinc-600">{m.calls}</div>
            </button>
          )
        })}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2">
          <Switch
            id="lessons-toggle"
            checked={settings.lessonsEnabled}
            onCheckedChange={(v) => setSettings({ lessonsEnabled: v })}
            disabled={running}
          />
          <label htmlFor="lessons-toggle" className="cursor-pointer font-mono text-[11px] tracking-wider text-zinc-400">
            EVOLUTION MEMORY <span className="text-zinc-600">· {lessons.length} lessons</span>
          </label>
        </div>

        <div className="ml-auto flex gap-2">
          {running ? (
            <Button
              onClick={abortMission}
              variant="outline"
              className="border-rose-400/50 bg-rose-400/5 font-mono text-xs font-bold tracking-widest text-rose-300 hover:bg-rose-400/15 hover:text-rose-200"
            >
              <Square className="mr-1.5 h-3.5 w-3.5" /> ABORT
            </Button>
          ) : (
            <Button
              onClick={launch}
              className="bg-amber-400 font-mono text-xs font-bold tracking-widest text-zinc-950 hover:bg-amber-300"
            >
              <Rocket className="mr-1.5 h-3.5 w-3.5" /> LAUNCH MISSION
            </Button>
          )}
        </div>
      </div>
    </section>
  )
}
