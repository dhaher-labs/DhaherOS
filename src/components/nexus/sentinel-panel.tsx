'use client'

import { useMemo } from 'react'
import { format } from 'date-fns'
import {
  Activity,
  Bot,
  BrainCircuit,
  HeartPulse,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { useNexus } from '@/lib/store'
import { usePulse, runSelfPrompt, runSymbiosisLap, formatDuration, type WatchLevel } from '@/lib/sentinel'

// ── BLACKHORNET NEXUS — SENTINEL PANEL (daemon control + watchlog) ───────

const LEVEL_STYLE: Record<WatchLevel, string> = {
  info: 'text-zinc-400',
  warn: 'text-amber-300',
  action: 'text-rose-300',
  self: 'text-fuchsia-300',
}

function StatChip({ icon: Icon, label, value, accent }: { icon: typeof Activity; label: string; value: string; accent?: string }) {
  return (
    <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/60 px-2 py-1.5">
      <p className="flex items-center gap-1 font-mono text-[8.5px] tracking-[0.18em] text-zinc-600">
        <Icon className="h-2.5 w-2.5" /> {label}
      </p>
      <p className={`mt-0.5 font-mono text-[12px] font-bold ${accent ?? 'text-zinc-200'}`}>{value}</p>
    </div>
  )
}

export function SentinelPanel() {
  const sentinel = useNexus((s) => s.sentinel)
  const setSentinelCfg = useNexus((s) => s.setSentinelCfg)
  const removeDirective = useNexus((s) => s.removeDirective)
  const clearDirectives = useNexus((s) => s.clearDirectives)
  const beats = usePulse((s) => s.beats)
  const bootedAt = usePulse((s) => s.bootedAt)
  const watchlog = usePulse((s) => s.watchlog)
  const pendingRestart = usePulse((s) => s.pendingRestart)
  const metaBusy = usePulse((s) => s.metaBusy)

  const uptime = useMemo(() => (bootedAt ? formatDuration(Date.now() - bootedAt) : '—'), [bootedAt, beats])

  const lastBeat = usePulse((s) => s.lastBeat)
  const alive = lastBeat > 0 && Date.now() - lastBeat < 10_000

  return (
    <section aria-label="Sentinel daemon" className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4">
      <h2 className="mb-3 flex items-center gap-2 font-mono text-xs font-bold tracking-[0.2em] text-zinc-300">
        <ShieldAlert className="h-4 w-4 text-rose-400" /> SENTINEL DAEMON
        <span
          className={`ml-auto flex items-center gap-1.5 font-mono text-[10px] tracking-widest ${
            sentinel.enabled ? (alive ? 'text-emerald-400' : 'text-amber-400') : 'text-zinc-600'
          }`}
          role="status"
          aria-live="polite"
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              sentinel.enabled ? (alive ? 'animate-pulse bg-emerald-400' : 'bg-amber-400') : 'bg-zinc-600'
            }`}
          />
          {sentinel.enabled ? (alive ? 'WATCHING' : 'STARTING') : 'DISARMED'}
        </span>
      </h2>

      <div className="mb-3 grid grid-cols-3 gap-1.5">
        <StatChip icon={HeartPulse} label="BEATS" value={beats.toLocaleString()} accent="text-rose-300" />
        <StatChip icon={Activity} label="UPTIME" value={uptime} />
        <StatChip icon={RotateCcw} label="RESTARTS" value={String(sentinel.restarts)} accent={sentinel.restarts > 0 ? 'text-amber-300' : undefined} />
        <StatChip icon={BrainCircuit} label="SELF-PROMPTS" value={String(sentinel.selfPrompts)} accent="text-fuchsia-300" />
        <StatChip icon={Users} label="SYMBIOSIS" value={String(sentinel.symbiosisLaps)} accent="text-teal-300" />
        <StatChip icon={ShieldAlert} label="STALLS" value={String(sentinel.stalls)} accent={sentinel.stalls > 0 ? 'text-rose-300' : undefined} />
      </div>

      <div className="mb-2.5 space-y-1.5">
        <div className="flex items-center justify-between rounded-lg border border-zinc-800/80 bg-zinc-950/60 px-2.5 py-1.5">
          <span className="font-mono text-[10px] tracking-[0.18em] text-zinc-400">DAEMON MASTER</span>
          <Switch
            checked={sentinel.enabled}
            onCheckedChange={(v) => setSentinelCfg({ enabled: v })}
            aria-label="Toggle sentinel daemon"
          />
        </div>
        <div className="flex items-center justify-between rounded-lg border border-zinc-800/80 bg-zinc-950/60 px-2.5 py-1.5">
          <span className="font-mono text-[10px] tracking-[0.18em] text-zinc-400">
            AUTO-RESTART ON CRASH
            <span className="ml-1.5 text-zinc-600">(cap 3)</span>
          </span>
          <Switch
            checked={sentinel.autoRestart}
            onCheckedChange={(v) => setSentinelCfg({ autoRestart: v })}
            aria-label="Toggle auto restart"
          />
        </div>
      </div>

      {pendingRestart && (
        <div className="mb-2.5 rounded-lg border border-amber-400/30 bg-amber-400/5 px-2.5 py-2">
          <p className="font-mono text-[10px] tracking-widest text-amber-300">
            ⟳ AUTO-RESTART #{pendingRestart.attempt} QUEUED — launching in {Math.max(0, Math.ceil((pendingRestart.at - Date.now()) / 1000))}s
          </p>
          <p className="mt-0.5 truncate text-[10.5px] text-zinc-400">{pendingRestart.objective}</p>
        </div>
      )}

      <div className="mb-2.5 grid grid-cols-2 gap-2">
        <Button
          size="sm"
          disabled={metaBusy || !sentinel.enabled}
          onClick={() => void runSelfPrompt()}
          className="h-8 bg-fuchsia-500/90 font-mono text-[10px] font-bold tracking-[0.15em] text-white hover:bg-fuchsia-400"
        >
          <BrainCircuit className="mr-1 h-3 w-3" /> {metaBusy ? 'CYCLING…' : 'SELF-PROMPT NOW'}
        </Button>
        <Button
          size="sm"
          disabled={metaBusy || !sentinel.enabled}
          onClick={() => void runSymbiosisLap()}
          variant="outline"
          className="h-8 border-teal-300/40 bg-zinc-950/60 font-mono text-[10px] font-bold tracking-[0.15em] text-teal-300 hover:border-teal-300/70 hover:bg-teal-300/10"
        >
          <Users className="mr-1 h-3 w-3" /> SYMBIOSIS LAP
        </Button>
      </div>

      {/* directives — the self-written genome */}
      <div className="mb-2.5">
        <div className="mb-1.5 flex items-center gap-2">
          <Sparkles className="h-3 w-3 text-fuchsia-400" />
          <span className="font-mono text-[9.5px] tracking-[0.2em] text-zinc-500">
            SELF-WRITTEN GENOME · {sentinel.directives.length}
          </span>
          {sentinel.directives.length > 0 && (
            <button
              onClick={clearDirectives}
              className="ml-auto font-mono text-[9px] tracking-widest text-zinc-600 hover:text-rose-400"
            >
              PURGE
            </button>
          )}
        </div>
        {sentinel.directives.length === 0 ? (
          <p className="rounded-lg border border-dashed border-zinc-800 px-2.5 py-3 text-center font-mono text-[10px] tracking-widest text-zinc-700">
            the daemon writes directives here — every mission inherits them
          </p>
        ) : (
          <ul className="nexus-scroll max-h-40 space-y-1 overflow-y-auto pr-1">
            {sentinel.directives.map((d) => (
              <li key={d.id} className="group rounded-lg border border-zinc-800/80 bg-zinc-950/50 px-2 py-1.5">
                <div className="flex items-start gap-1.5">
                  <Badge
                    variant="outline"
                    className={`mt-0.5 h-3.5 shrink-0 border-0 px-1 font-mono text-[8px] tracking-widest ${
                      d.origin === 'symbiosis' ? 'bg-teal-400/10 text-teal-300' : 'bg-fuchsia-400/10 text-fuchsia-300'
                    }`}
                  >
                    {d.origin === 'symbiosis' ? 'SYMBIO' : 'SELF'}
                  </Badge>
                  <p className="min-w-0 flex-1 text-[10.5px] leading-snug text-zinc-300">{d.text}</p>
                  <button
                    aria-label="Remove directive"
                    onClick={() => removeDirective(d.id)}
                    className="shrink-0 rounded p-0.5 text-zinc-700 opacity-0 transition-opacity hover:text-rose-400 group-hover:opacity-100"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
                {d.evidence && <p className="mt-0.5 pl-1 text-[9px] italic leading-snug text-zinc-600">{d.evidence}</p>}
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* watchlog */}
      <div>
        <p className="mb-1.5 flex items-center gap-1.5 font-mono text-[9.5px] tracking-[0.2em] text-zinc-500">
          <Bot className="h-3 w-3 text-rose-400" /> WATCHDOG JOURNAL
        </p>
        <div className="nexus-scroll max-h-36 overflow-y-auto rounded-lg border border-zinc-800/80 bg-black/40 px-2 py-1.5">
          {watchlog.length === 0 ? (
            <p className="py-2 text-center font-mono text-[10px] tracking-widest text-zinc-700">— journal empty —</p>
          ) : (
            <ul className="space-y-0.5">
              {[...watchlog].reverse().map((w) => (
                <li key={w.id} className="font-mono text-[9.5px] leading-relaxed">
                  <span className="text-zinc-700">{format(new Date(w.ts), 'HH:mm:ss')}</span>{' '}
                  <span className={LEVEL_STYLE[w.level]}>{w.text}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {sentinel.crashLog.length > 0 && (
        <details className="mt-2">
          <summary className="cursor-pointer font-mono text-[9.5px] tracking-[0.2em] text-zinc-500 hover:text-zinc-300">
            CRASH LEDGER · {sentinel.crashLog.length}
          </summary>
          <ul className="mt-1.5 space-y-1">
            {sentinel.crashLog.map((c) => (
              <li key={c.id} className="rounded border border-zinc-800/60 bg-zinc-950/50 px-2 py-1.5">
                <p className="truncate text-[10px] text-zinc-400">{c.objective}</p>
                <p className="mt-0.5 font-mono text-[8.5px] tracking-wider text-zinc-600">
                  {format(new Date(c.at), 'dd MMM HH:mm')} · {c.mode.toUpperCase()} ·{' '}
                  <span className="text-rose-400/80">{c.reason.slice(0, 70)}</span>
                  {c.restarted && <span className="ml-1 text-emerald-400/80">↻ restarted</span>}
                </p>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  )
}
