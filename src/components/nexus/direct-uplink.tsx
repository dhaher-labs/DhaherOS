'use client'

import { useEffect, useRef, useState } from 'react'
import { Eraser, SendHorizonal } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { AGENTS } from '@/lib/agents'
import { useNexus } from '@/lib/store'
import { AGENT_ICONS } from './agent-icon'
import type { AgentId, ChatMsg, StreamEvent } from '@/lib/types'

interface DirectUplinkProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function DirectUplink({ open, onOpenChange }: DirectUplinkProps) {
  const [agentId, setAgentId] = useState<AgentId>('commander')
  const [msgs, setMsgs] = useState<ChatMsg[]>([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const lessons = useNexus((s) => s.lessons)
  const settings = useNexus((s) => s.settings)
  const weights = useNexus((s) => s.weights)
  const boxRef = useRef<HTMLDivElement>(null)

  const agent = AGENTS.find((a) => a.id === agentId) ?? AGENTS[0]

  useEffect(() => {
    boxRef.current?.scrollTo({ top: boxRef.current.scrollHeight })
  }, [msgs])

  const send = async () => {
    const text = input.trim()
    if (!text || busy) return
    const next: ChatMsg[] = [...msgs, { role: 'user', content: text }]
    setMsgs([...next, { role: 'assistant', content: '' }])
    setInput('')
    setBusy(true)
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agentId,
          messages: next,
          lessons: settings.lessonsEnabled ? lessons.slice(0, 5).map((l) => l.text) : [],
          weights,
        }),
      })
      if (!res.ok || !res.body) {
        const j = (await res.json().catch(() => ({}))) as { error?: string }
        throw new Error(j.error ?? `HTTP ${res.status}`)
      }
      const reader = res.body.getReader()
      const dec = new TextDecoder()
      let buf = ''
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        buf += dec.decode(value, { stream: true })
        const parts = buf.split('\n\n')
        buf = parts.pop() ?? ''
        for (const p of parts) {
          if (!p.startsWith('data:')) continue
          let ev: StreamEvent
          try {
            ev = JSON.parse(p.slice(5).trim()) as StreamEvent
          } catch {
            continue
          }
          if (ev.t === 'delta') {
            setMsgs((ms) => {
              const copy = [...ms]
              const last = copy[copy.length - 1]
              if (last && last.role === 'assistant') {
                copy[copy.length - 1] = { ...last, content: last.content + ev.text }
              }
              return copy
            })
          } else if (ev.t === 'error') {
            throw new Error(ev.message)
          }
        }
      }
    } catch (e) {
      setMsgs((ms) => {
        const copy = [...ms]
        const last = copy[copy.length - 1]
        if (last && last.role === 'assistant' && !last.content) {
          copy[copy.length - 1] = {
            role: 'assistant',
            content: `⚠ uplink error: ${e instanceof Error ? e.message : String(e)}`,
          }
        }
        return copy
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="dialog-safe gap-3 border-zinc-800 bg-zinc-950 p-4 text-zinc-100 sm:max-w-xl sm:p-5">
        <DialogHeader>
          <DialogTitle className="pr-8 font-mono text-sm font-bold tracking-[0.2em] text-amber-400">
            DIRECT UPLINK
          </DialogTitle>
          <DialogDescription className="pr-6 text-[11.5px] text-zinc-500">
            Bicara langsung dengan satu agen. Persona, weight, dan lessons diinjeksikan server-side — stateless.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-label="Select agent">
          {AGENTS.map((a) => {
            const Icon = AGENT_ICONS[a.id]
            const active = a.id === agentId
            return (
              <button
                key={a.id}
                role="radio"
                aria-checked={active}
                onClick={() => {
                  setAgentId(a.id)
                  setMsgs([])
                }}
                disabled={busy}
                className={`flex flex-col items-center gap-1 rounded-md border px-1 py-1.5 transition-colors ${
                  active ? `${a.accent.border} ${a.accent.bg}` : 'border-zinc-800 bg-zinc-900/60 hover:border-zinc-700'
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? a.accent.text : 'text-zinc-500'}`} />
                <span className={`w-full truncate text-center font-mono text-[8px] tracking-wider ${active ? a.accent.text : 'text-zinc-500'}`}>
                  {a.codename}
                </span>
              </button>
            )
          })}
        </div>

        <div
          ref={boxRef}
          className="nexus-scroll h-56 space-y-3 overflow-y-auto rounded-lg border border-zinc-800 bg-zinc-900/40 p-3 font-mono text-[12px] sm:h-64"
          aria-live="polite"
        >
          {msgs.length === 0 && (
            <p className="pt-16 text-center text-[11px] tracking-widest text-zinc-600">
              — uplink idle · select agent and transmit —
            </p>
          )}
          {msgs.map((m, i) =>
            m.role === 'user' ? (
              <div key={i} className="flex justify-end">
                <p className="max-w-[85%] whitespace-pre-wrap rounded-lg rounded-br-sm bg-amber-400/15 px-2.5 py-1.5 text-amber-100">
                  {m.content}
                </p>
              </div>
            ) : (
              <div key={i}>
                <span className={`text-[10.5px] font-bold tracking-widest ${agent.accent.text}`}>
                  {agent.codename}
                  {busy && i === msgs.length - 1 && (
                    <span className="ml-1 inline-block h-3 w-1.5 animate-pulse bg-current align-middle" />
                  )}
                </span>
                <p className="mt-0.5 whitespace-pre-wrap break-words text-zinc-300">{m.content || '…'}</p>
              </div>
            ),
          )}
        </div>

        <div className="flex gap-2">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Clear conversation"
            onClick={() => setMsgs([])}
            disabled={busy}
            className="h-9 w-9 shrink-0 text-zinc-500 hover:text-zinc-300"
          >
            <Eraser className="h-4 w-4" />
          </Button>
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                void send()
              }
            }}
            placeholder={`transmit to ${agent.codename}…`}
            aria-label="Message to agent"
            disabled={busy}
            className="h-9 border-zinc-800 bg-zinc-950 font-mono text-[12px] text-zinc-200 placeholder:text-zinc-600"
          />
          <Button
            onClick={() => void send()}
            disabled={busy || !input.trim()}
            aria-label="Transmit"
            className="h-9 shrink-0 bg-amber-400 text-zinc-950 hover:bg-amber-300"
          >
            <SendHorizonal className="h-4 w-4" />
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
