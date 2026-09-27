'use client'

import { useEffect, useRef, useState } from 'react'
import { TerminalSquare } from 'lucide-react'
import { useNexus } from '@/lib/store'
import { MODE_PHASES, PHASES } from '@/lib/phases'
import { runSandbox } from '@/lib/runner'

// ── OWN TERMINAL (openfang: the agent OS gets a shell) ──────────────────
// Operator-facing console: system status, memory introspection, and a real
// JS executor wired to the same browser sandbox the SELF-BUILD organs use.
// `run <js>` executes instantly — your body, your device.

interface Line {
  id: number
  kind: 'in' | 'out' | 'err' | 'sys'
  text: string
}

let lineId = 0

export function TerminalPane() {
  const [lines, setLines] = useState<Line[]>([
    { id: lineId++, kind: 'sys', text: 'nexus-shell v1.0 — browser-native. type `help` for commands.' },
  ])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const boxRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    boxRef.current?.scrollTo({ top: boxRef.current.scrollHeight })
  }, [lines])

  const push = (kind: Line['kind'], text: string) =>
    setLines((ls) => [...ls.slice(-160), { id: lineId++, kind, text }])

  const exec = async (raw: string) => {
    const cmd = raw.trim()
    if (!cmd) return
    push('in', `$ ${cmd}`)
    const s = useNexus.getState()
    const [head, ...rest] = cmd.split(' ')
    const arg = rest.join(' ')

    switch (head.toLowerCase()) {
      case 'help':
        push('out', [
          'help              this list',
          'status            mission, phases, weights summary',
          'channels          LLM channel ledger',
          'missions [n]      last n archived missions',
          'lessons [n]       top n distilled lessons',
          'genome            runnable organs list',
          'run <js>          execute JS in browser sandbox',
          'forget all        wipe lessons + genome',
          'clear             clear screen',
        ].join('\n'))
        break
      case 'status': {
        const m = s.mission
        push('out', [
          `mission : ${m ? `${m.status.toUpperCase()} [${m.mode}] ${m.objective.slice(0, 60)}` : 'idle'}`,
          `phase   : ${m?.currentPhase ? `${PHASES[m.currentPhase].label} (${m.phaseIndex + 1}/${MODE_PHASES[m.mode].length})` : '—'}`,
          `archive : ${s.archive.length} · lessons ${s.lessons.length} · genome ${s.genome.length}`,
          `weights : ${Object.entries(s.weights)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 4)
            .map(([k, v]) => `${k.slice(0, 4)}:${v.toFixed(2)}`)
            .join('  ')}`,
        ].join('\n'))
        break
      }
      case 'channels':
        push(
          'out',
          s.channels
            .map((c) => {
              const h = s.channelHealth[c.id]
              return `${c.enabled ? '●' : '○'} ${c.label.padEnd(14)} ${c.kind.padEnd(10)} ${h ? `${h.ok}✓/${h.fail}✗` : 'unused'}${c.locked ? '  [free-core]' : ''}`
            })
            .join('\n') || 'no channels',
        )
        break
      case 'missions':
        push(
          'out',
          s.archive
            .slice(0, Number(arg) || 5)
            .map((m, i) => `${String(i + 1).padStart(2)}. [${m.status[0].toUpperCase()}] (${m.mode}) ${m.objective.slice(0, 70)}`)
            .join('\n') || 'archive empty',
        )
        break
      case 'lessons':
        push(
          'out',
          s.lessons
            .slice(0, Number(arg) || 5)
            .map((l, i) => `${i + 1}. ${l.text}`)
            .join('\n') || 'no lessons yet — run FULL COUNCIL',
        )
        break
      case 'genome':
        push(
          'out',
          s.genome
            .map((o) => `${o.name} (grade ${o.grade}) — ${o.purpose.slice(0, 60)}`)
            .join('\n') || 'genome empty — run SELF-BUILD mission',
        )
        break
      case 'run': {
        if (!arg) {
          push('err', 'usage: run <javascript — define function main(input)>')
          break
        }
        setBusy(true)
        const r = await runSandbox(arg, {}, 4000)
        setBusy(false)
        if (r.logs.length) push('out', r.logs.join('\n'))
        if (r.ok) push('out', `→ ${r.result ?? 'void'}  (${r.ms}ms)`)
        else push('err', r.error ?? 'failed')
        break
      }
      case 'forget':
        if (arg.trim().toLowerCase() === 'all') {
          useNexus.setState({ lessons: [], genome: [] })
          push('out', 'lessons + genome wiped. memory core lighter.')
        } else push('err', 'usage: forget all')
        break
      case 'clear':
        setLines([])
        break
      default:
        push('err', `unknown command: ${head} — try help`)
    }
  }

  return (
    <section aria-label="Nexus terminal" className="rounded-xl border border-zinc-800 bg-zinc-900/50">
      <div className="flex items-center gap-2 border-b border-zinc-800/80 px-4 py-2.5">
        <TerminalSquare className="h-4 w-4 text-purple-400" />
        <h2 className="font-mono text-xs font-bold tracking-[0.2em] text-zinc-300">NEXUS TERMINAL</h2>
        <span className="rounded border border-zinc-800 bg-zinc-950 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500">
          tty0 · own body
        </span>
      </div>
      <div
        ref={boxRef}
        className="nexus-scroll h-56 overflow-y-auto px-4 py-3 font-mono text-[11.5px] leading-relaxed"
      >
        {lines.map((l) => (
          <pre
            key={l.id}
            className={`whitespace-pre-wrap break-words ${
              l.kind === 'in'
                ? 'text-amber-300'
                : l.kind === 'err'
                  ? 'text-rose-400'
                  : l.kind === 'sys'
                    ? 'text-zinc-600'
                    : 'text-zinc-300'
            }`}
          >
            {l.text}
          </pre>
        ))}
        {busy && <pre className="animate-pulse text-purple-400">■ executing…</pre>}
      </div>
      <div className="border-t border-zinc-800/80 px-4 py-2">
        <div className="flex items-center gap-2 font-mono text-[12px]">
          <span className="text-purple-400">$</span>
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                void exec(input)
                setInput('')
              }
            }}
            placeholder="help"
            aria-label="Terminal command"
            className="w-full bg-transparent text-zinc-200 outline-none placeholder:text-zinc-700"
          />
        </div>
      </div>
    </section>
  )
}
