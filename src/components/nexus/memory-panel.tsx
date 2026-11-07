'use client'

import { useMemo, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import { format } from 'date-fns'
import { ChevronDown, ChevronRight, Database, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Badge } from '@/components/ui/badge'
import { useNexus } from '@/lib/store'
import { runSandbox } from '@/lib/runner'
import type { MissionRecord } from '@/lib/types'

const MODE_SHORT: Record<string, string> = { quick: 'STRIKE', deep: 'RECON', council: 'COUNCIL', build: 'BUILD' }

function RecordRow({ m }: { m: MissionRecord }) {
  const deleteMission = useNexus((s) => s.deleteMission)
  const [open, setOpen] = useState(false)
  const statusColor =
    m.status === 'completed'
      ? 'text-emerald-400'
      : m.status === 'aborted'
        ? 'text-zinc-400'
        : 'text-rose-400'

  return (
    <li className="rounded-lg border border-zinc-800/80 bg-zinc-950/50">
      <button
        className="flex w-full items-center gap-2 px-2.5 py-2 text-left"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
      >
        {open ? <ChevronDown className="h-3.5 w-3.5 shrink-0 text-zinc-600" /> : <ChevronRight className="h-3.5 w-3.5 shrink-0 text-zinc-600" />}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[12px] text-zinc-300">{m.objective}</span>
          <span className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-[9.5px] text-zinc-600">
            <span>{format(new Date(m.startedAt), 'dd MMM · HH:mm')}</span>
            <span className={`font-bold ${statusColor}`}>● {m.status.toUpperCase()}</span>
            <Badge variant="outline" className="h-4 border-zinc-800 px-1 font-mono text-[8.5px] tracking-widest text-zinc-500">
              {MODE_SHORT[m.mode] ?? m.mode}
            </Badge>
            {m.consensus && <span className="text-lime-400/80">C:{m.consensus.score}</span>}
          </span>
        </span>
        <span
          role="button"
          tabIndex={0}
          aria-label="Delete mission"
          className="shrink-0 rounded p-1 text-zinc-600 hover:bg-zinc-800 hover:text-rose-400"
          onClick={(e) => {
            e.stopPropagation()
            deleteMission(m.id)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.stopPropagation()
              deleteMission(m.id)
            }
          }}
        >
          <Trash2 className="h-3.5 w-3.5" />
        </span>
      </button>
      {open && (
        <div className="border-t border-zinc-800/80 px-3 py-2.5">
          {m.consensus?.dissent && (
            <p className="mb-2 font-mono text-[10px] text-rose-300/80">⚖ {m.consensus.dissent}</p>
          )}
          {m.report ? (
            <div className="nexus-scroll max-h-64 overflow-y-auto pr-1">
              <div className="md-report md-report-compact">
                <ReactMarkdown>{m.report}</ReactMarkdown>
              </div>
            </div>
          ) : (
            <p className="text-[11px] text-zinc-600">no artifact — mission {m.status}</p>
          )}
          {m.lessons && m.lessons.length > 0 && (
            <ul className="mt-2 space-y-1 border-t border-zinc-800/60 pt-2">
              {m.lessons.map((l, i) => (
                <li key={i} className="text-[10.5px] text-zinc-500">
                  <span className="text-fuchsia-400/90">▸ {l.text}</span>
                  {l.evidence && <span className="block text-[9.5px] text-zinc-700">{l.evidence}</span>}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </li>
  )
}

export function MemoryPanel() {
  const archive = useNexus((s) => s.archive)
  const lessons = useNexus((s) => s.lessons)
  const genome = useNexus((s) => s.genome)
  const forgetLesson = useNexus((s) => s.forgetLesson)
  const removeOrgan = useNexus((s) => s.removeOrgan)
  const [q, setQ] = useState('')
  const [organOut, setOrganOut] = useState<Record<string, { ok: boolean; text: string }>>({})
  const [organIn, setOrganIn] = useState<Record<string, string>>({})

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    if (!needle) return archive
    return archive.filter((m) => m.objective.toLowerCase().includes(needle))
  }, [archive, q])

  // organ contract is main(input) — operator supplies it: raw string or JSON
  const runOrgan = async (id: string, code: string) => {
    setOrganOut((o) => ({ ...o, [id]: { ok: true, text: 'executing…' } }))
    const raw = (organIn[id] ?? '').trim()
    let input: unknown = {}
    if (raw) {
      try {
        input = JSON.parse(raw) as unknown
      } catch {
        input = raw // plain string input
      }
    }
    const r = await runSandbox(code, input)
    const text = [
      ...r.logs.slice(0, 10),
      r.ok ? `→ ${r.result ?? 'void'} (${r.ms}ms)` : `ERROR: ${r.error}`,
    ].join('\n')
    setOrganOut((o) => ({ ...o, [id]: { ok: r.ok, text } }))
  }

  return (
    <section aria-label="Memory core" className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4">
      <h2 className="mb-3 flex items-center gap-2 font-mono text-xs font-bold tracking-[0.2em] text-zinc-300">
        <Database className="h-4 w-4 text-teal-300" /> MEMORY CORE
        <span className="ml-auto font-mono text-[10px] tracking-widest text-zinc-600">LOCAL · COGNEE LIFECYCLE</span>
      </h2>

      <Tabs defaultValue="archive">
        <TabsList className="grid w-full grid-cols-3 bg-zinc-950">
          <TabsTrigger value="archive" className="font-mono text-[10.5px] tracking-widest data-[state=active]:text-amber-300">
            ARCHIVE · {archive.length}
          </TabsTrigger>
          <TabsTrigger value="lessons" className="font-mono text-[10.5px] tracking-widest data-[state=active]:text-fuchsia-300">
            LESSONS · {lessons.length}
          </TabsTrigger>
          <TabsTrigger value="genome" className="font-mono text-[10.5px] tracking-widest data-[state=active]:text-purple-300">
            GENOME · {genome.length}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="archive" className="mt-3">
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="search missions…"
            aria-label="Search archived missions"
            className="h-8 border-zinc-800 bg-zinc-950/80 font-mono text-[12px] text-zinc-300 placeholder:text-zinc-600"
          />
          <ul className="nexus-scroll mt-2 max-h-[420px] space-y-1.5 overflow-y-auto pr-1">
            {filtered.length === 0 && (
              <li className="py-8 text-center font-mono text-[11px] tracking-widest text-zinc-600">
                {archive.length === 0 ? '— memory empty —' : '— no match —'}
              </li>
            )}
            {filtered.map((m) => (
              <RecordRow key={m.id} m={m} />
            ))}
          </ul>
        </TabsContent>

        <TabsContent value="lessons" className="mt-3">
          <ul className="nexus-scroll max-h-[452px] space-y-1.5 overflow-y-auto pr-1">
            {lessons.length === 0 && (
              <li className="py-8 text-center font-mono text-[11px] tracking-widest text-zinc-600">
                — no lessons yet —
                <br />
                <span className="text-[10px] text-zinc-700">run FULL COUNCIL missions; EVOLVER distills them here</span>
              </li>
            )}
            {lessons.map((l) => (
              <li key={l.id} className="group rounded-lg border border-zinc-800/80 bg-zinc-950/50 px-2.5 py-2">
                <div className="flex items-start gap-2">
                  <span className="mt-0.5 text-fuchsia-400">▸</span>
                  <p className="min-w-0 flex-1 text-[11.5px] leading-snug text-zinc-300">{l.text}</p>
                  <button
                    aria-label="Forget lesson"
                    className="shrink-0 rounded p-0.5 text-zinc-700 hover:text-rose-400"
                    onClick={() => forgetLesson(l.id)}
                  >
                    <Trash2 className="h-3 w-3.5" />
                  </button>
                </div>
                {l.evidence && <p className="mt-1 pl-4 text-[10px] italic leading-snug text-zinc-600">{l.evidence}</p>}
                <p className="mt-1 pl-4 font-mono text-[9px] text-zinc-700">{format(new Date(l.createdAt), 'dd MMM HH:mm')}</p>
              </li>
            ))}
          </ul>
        </TabsContent>

        <TabsContent value="genome" className="mt-3">
          <ul className="nexus-scroll max-h-[452px] space-y-1.5 overflow-y-auto pr-1">
            {genome.length === 0 && (
              <li className="py-8 text-center font-mono text-[11px] tracking-widest text-zinc-600">
                — genome empty —
                <br />
                <span className="text-[10px] text-zinc-700">run SELF-BUILD missions; surviving organs absorb here</span>
              </li>
            )}
            {genome.map((o) => (
              <li key={o.id} className="rounded-lg border border-zinc-800/80 bg-zinc-950/50 px-2.5 py-2">
                <div className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate font-mono text-[11.5px] font-bold text-purple-300">{o.name}</span>
                  <span className="shrink-0 font-mono text-[9px] text-zinc-500">grade {o.grade}</span>
                  <button
                    aria-label={`Run organ ${o.name}`}
                    onClick={() => void runOrgan(o.id, o.code)}
                    className="shrink-0 rounded border border-purple-400/40 px-1.5 py-0.5 font-mono text-[9px] tracking-widest text-purple-300 hover:bg-purple-400/10"
                  >
                    RUN
                  </button>
                  <button
                    aria-label={`Remove organ ${o.name}`}
                    className="shrink-0 rounded p-0.5 text-zinc-700 hover:text-rose-400"
                    onClick={() => removeOrgan(o.id)}
                  >
                    <Trash2 className="h-3 w-3.5" />
                  </button>
                </div>
                <p className="mt-0.5 truncate text-[10.5px] text-zinc-500">{o.purpose}</p>
                <div className="mt-1.5 flex items-center gap-1.5">
                  <Input
                    value={organIn[o.id] ?? ''}
                    onChange={(e) => setOrganIn((m) => ({ ...m, [o.id]: e.target.value }))}
                    placeholder="input: string or JSON…"
                    aria-label={`Organ input for ${o.name}`}
                    className="h-8 flex-1 border-zinc-800/80 bg-zinc-950/80 px-2 font-mono text-[10px] text-zinc-300 placeholder:text-zinc-700"
                  />
                </div>
                {organOut[o.id] && (
                  <pre
                    className={`nexus-scroll mt-1.5 max-h-32 overflow-y-auto whitespace-pre-wrap break-words rounded border px-2 py-1.5 font-mono text-[10px] ${
                      organOut[o.id].ok
                        ? 'border-emerald-400/25 bg-emerald-400/5 text-emerald-200/90'
                        : 'border-rose-400/30 bg-rose-400/5 text-rose-300'
                    }`}
                  >
                    {organOut[o.id].text}
                  </pre>
                )}
              </li>
            ))}
          </ul>
        </TabsContent>
      </Tabs>
    </section>
  )
}
