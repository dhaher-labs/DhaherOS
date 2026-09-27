'use client'

import { useEffect, useRef } from 'react'
import {
  Check,
  Eraser,
  Globe,
  Loader2,
  Radio,
  Search,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useNexus } from '@/lib/store'
import { AGENT_MAP } from '@/lib/agents'

function stamp(ts: number): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(new Date(ts))
}

function ToolIcon({ label }: { label: string }) {
  if (label.startsWith('web_search')) return <Search className="h-3 w-3 shrink-0" />
  if (label.startsWith('page_read')) return <Globe className="h-3 w-3 shrink-0" />
  return <Radio className="h-3 w-3 shrink-0" />
}

export function LiveFeed() {
  const feed = useNexus((s) => s.feed)
  const clearFeed = useNexus((s) => s.clearFeed)
  const running = useNexus((s) => s.mission?.status === 'running')
  const boxRef = useRef<HTMLDivElement>(null)
  const stickRef = useRef(true)

  useEffect(() => {
    const el = boxRef.current
    if (el && stickRef.current) el.scrollTop = el.scrollHeight
  }, [feed])

  const onScroll = () => {
    const el = boxRef.current
    if (!el) return
    stickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 140
  }

  return (
    <section
      aria-label="Live feed"
      className="flex flex-col rounded-xl border border-zinc-800 bg-zinc-900/50"
    >
      <div className="flex items-center gap-2 border-b border-zinc-800/80 px-4 py-2.5">
        <span className="flex items-center gap-1.5">
          <span className={`h-1.5 w-1.5 rounded-full ${running ? 'bg-amber-400 animate-pulse' : 'bg-zinc-600'}`} />
          <h2 className="font-mono text-xs font-bold tracking-[0.2em] text-zinc-300">LIVE FEED</h2>
        </span>
        <span className="rounded border border-zinc-800 bg-zinc-950 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500">
          CH-01 · {feed.length}
        </span>
        <Button
          variant="ghost"
          size="sm"
          onClick={clearFeed}
          disabled={running}
          className="ml-auto h-7 px-2 font-mono text-[10px] tracking-widest text-zinc-500 hover:text-zinc-300"
        >
          <Eraser className="mr-1 h-3 w-3" /> CLEAR
        </Button>
      </div>

      <div
        ref={boxRef}
        onScroll={onScroll}
        className="nexus-scroll max-h-[440px] min-h-[240px] overflow-y-auto px-4 py-3 font-mono text-[12.5px] leading-relaxed"
      >
        {feed.length === 0 && (
          <p className="py-10 text-center text-zinc-600">
            — channel open · awaiting orders —
            <br />
            <span className="text-[11px] text-zinc-700">launch a mission or open a direct uplink</span>
          </p>
        )}

        <ul className="space-y-2.5">
          {feed.map((f) => {
            const time = stamp(f.ts)
            if (f.kind === 'system') {
              return (
                <li key={f.id} className="flex items-center gap-2 text-[11px] tracking-widest text-zinc-500">
                  <span className="h-px flex-1 bg-zinc-800" />
                  <span>
                    <span className="text-zinc-700">[{time}] </span>
                    {f.label}
                  </span>
                  <span className="h-px flex-1 bg-zinc-800" />
                </li>
              )
            }
            if (f.kind === 'phase') {
              return (
                <li key={f.id} className="rounded-md border border-amber-400/25 bg-amber-400/5 px-3 py-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-[12px] font-bold tracking-widest text-amber-300">{f.label}</span>
                    <span className="text-[10px] text-zinc-600">{time}</span>
                  </div>
                  {f.text && <p className="mt-0.5 text-[11px] text-zinc-500">{f.text}</p>}
                </li>
              )
            }
            if (f.kind === 'tool') {
              const stat = f.status
              return (
                <li key={f.id} className="pl-1 text-emerald-400/90">
                  <div className="flex items-center gap-1.5">
                    {stat === 'running' ? (
                      <Loader2 className="h-3 w-3 shrink-0 animate-spin" />
                    ) : stat === 'ok' ? (
                      <Check className="h-3 w-3 shrink-0" />
                    ) : (
                      <X className="h-3 w-3 shrink-0 text-rose-400" />
                    )}
                    <ToolIcon label={f.label} />
                    <span className="truncate">{f.label}</span>
                    {f.detail && <span className="truncate text-[10.5px] text-zinc-600">— {f.detail}</span>}
                  </div>
                </li>
              )
            }
            if (f.kind === 'channel') {
              const okStat = f.status === 'ok'
              return (
                <li key={f.id} className={`pl-1 ${okStat ? 'text-cyan-100/70' : 'text-rose-300/90'}`}>
                  <div className="flex items-center gap-1.5">
                    {okStat ? <Check className="h-3 w-3 shrink-0" /> : <X className="h-3 w-3 shrink-0" />}
                    <span className="truncate">{f.label}</span>
                    <span className="truncate text-[10.5px] text-zinc-600">— {f.detail ?? f.text}</span>
                  </div>
                </li>
              )
            }
            if (f.kind === 'consensus') {
              const m = f.label.match(/(\d+)\/100/)
              const score = m ? Number(m[1]) : 50
              return (
                <li key={f.id} className="rounded-md border border-lime-300/30 bg-lime-300/5 px-3 py-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-[12px] font-bold tracking-widest text-lime-300">{f.label}</span>
                    <span className="text-[10px] text-zinc-600">{time}</span>
                  </div>
                  <div className="mt-1.5 h-1 w-full overflow-hidden rounded bg-zinc-800">
                    <div
                      className={`h-full rounded ${score >= 70 ? 'bg-lime-300' : score >= 40 ? 'bg-amber-400' : 'bg-rose-400'}`}
                      style={{ width: `${score}%` }}
                    />
                  </div>
                  {f.text && <p className="mt-1.5 whitespace-pre-wrap text-[11.5px] text-zinc-300">{f.text}</p>}
                </li>
              )
            }
            if (f.kind === 'error') {
              return (
                <li key={f.id} className="rounded-md border border-rose-400/40 bg-rose-400/10 px-3 py-2 text-rose-300">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-[12px] font-bold tracking-widest">⚠ {f.label}</span>
                    <span className="text-[10px] text-zinc-600">{time}</span>
                  </div>
                  <p className="mt-0.5 whitespace-pre-wrap text-[11.5px]">{f.text}</p>
                </li>
              )
            }
            // agent
            const a = f.agent ? AGENT_MAP[f.agent] : null
            return (
              <li key={f.id}>
                <div className="flex items-baseline gap-2">
                  <span className={`text-[11.5px] font-bold tracking-widest ${a?.accent.text ?? 'text-zinc-300'}`}>
                    {f.label}
                    {f.streaming && <span className="ml-1 inline-block h-3 w-1.5 animate-pulse bg-current align-middle" />}
                  </span>
                  <span className="text-[10px] text-zinc-700">{time}</span>
                </div>
                {f.text && (
                  <p className="mt-0.5 whitespace-pre-wrap break-words pl-0 text-zinc-300">{f.text}</p>
                )}
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}
