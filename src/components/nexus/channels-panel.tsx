'use client'

import { useState } from 'react'
import { Cable, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { useNexus, DEFAULT_CHANNELS } from '@/lib/store'
import type { ChannelKind } from '@/lib/types'

// ── CHANNELS PANEL — OmniRoute fusion ───────────────────────────────────
// The system is ALWAYS connected: Z-AI CORE is the free guaranteed route;
// operator BYOK channels (OpenAI-compatible / Anthropic) join the rotation.
// Health ledger: dead/limited channels failover automatically and are
// visibly marked — never silently trusted again.

export function ChannelsPanel() {
  const channels = useNexus((s) => s.channels)
  const health = useNexus((s) => s.channelHealth)
  const updateChannel = useNexus((s) => s.updateChannel)
  const removeChannel = useNexus((s) => s.removeChannel)

  const [addOpen, setAddOpen] = useState(false)
  const [kind, setKind] = useState<ChannelKind>('openai')
  const [label, setLabel] = useState('')
  const [baseUrl, setBaseUrl] = useState('')
  const [apiKey, setApiKey] = useState('')
  const [model, setModel] = useState('')

  const add = () => {
    if (!label.trim()) return
    useNexus.getState().addChannel({
      id: crypto.randomUUID(),
      kind,
      label: label.trim().slice(0, 24).toUpperCase(),
      baseUrl: baseUrl.trim() || undefined,
      apiKey: apiKey.trim() || undefined,
      model: model.trim() || undefined,
      enabled: true,
    })
    setLabel('')
    setBaseUrl('')
    setApiKey('')
    setModel('')
    setAddOpen(false)
  }

  return (
    <section aria-label="LLM channels" className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4">
      <h2 className="mb-1 flex items-center gap-2 font-mono text-xs font-bold tracking-[0.2em] text-zinc-300">
        <Cable className="h-4 w-4 text-cyan-100" /> CHANNELS
        <span className="ml-auto font-mono text-[10px] tracking-widest text-zinc-600">OMNIROUTE FUSION</span>
      </h2>
      <p className="mb-3 text-[10px] leading-relaxed text-zinc-600">
        Free core route is locked on — the hive never goes dark. BYOK routes join the rotation; dead/limited ones
        auto-failover and get marked here.
      </p>

      <ul className="space-y-1.5">
        {channels.map((c) => {
          const h = health[c.id]
          const dot =
            !c.enabled
              ? 'bg-zinc-600'
              : h?.lastStatus === 'ok'
                ? 'bg-emerald-400'
                : h?.lastStatus === 'fail'
                  ? 'bg-rose-400 animate-pulse'
                  : 'bg-zinc-500'
          return (
            <li key={c.id} className="rounded-lg border border-zinc-800/80 bg-zinc-950/50 px-2.5 py-2">
              <div className="flex items-center gap-2">
                <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dot}`} />
                <span className="min-w-0 flex-1 truncate font-mono text-[11px] font-bold tracking-wider text-zinc-300">
                  {c.label}
                </span>
                <span className="shrink-0 rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[8.5px] tracking-widest text-zinc-500">
                  {c.kind.toUpperCase()}
                </span>
                {!c.locked && (
                  <Switch
                    checked={c.enabled}
                    onCheckedChange={(v) => updateChannel(c.id, { enabled: v })}
                    aria-label={`Toggle ${c.label}`}
                    className="scale-75"
                  />
                )}
                {!c.locked && (
                  <button
                    aria-label={`Remove ${c.label}`}
                    className="shrink-0 rounded p-0.5 text-zinc-700 hover:text-rose-400"
                    onClick={() => removeChannel(c.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 font-mono text-[9px] text-zinc-600">
                {c.model && <span>{c.model}</span>}
                {h && h.ok + h.fail > 0 && (
                  <span>
                    ledger <span className="text-emerald-500">{h.ok}✓</span> / <span className="text-rose-500">{h.fail}✗</span>
                  </span>
                )}
                {h?.lastError && <span className="truncate text-rose-400/70">{h.lastError.slice(0, 60)}</span>}
                {c.locked && <span className="text-amber-400/70">FREE · ALWAYS-ON · GUARANTEED ROUTE</span>}
              </div>
            </li>
          )
        })}
      </ul>

      <Button
        variant="outline"
        size="sm"
        onClick={() => setAddOpen(true)}
        className="mt-2 w-full border-dashed border-zinc-700 font-mono text-[10.5px] tracking-widest text-zinc-400 hover:border-cyan-100/40 hover:text-cyan-100"
      >
        <Plus className="mr-1 h-3.5 w-3.5" /> ADD CHANNEL
      </Button>

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-w-md border-zinc-800 bg-zinc-950 p-4 text-zinc-100 sm:p-5">
          <DialogHeader>
            <DialogTitle className="font-mono text-sm font-bold tracking-[0.2em] text-cyan-100">ADD LLM CHANNEL</DialogTitle>
            <DialogDescription className="text-[11px] text-zinc-500">
              BYOK — keys stay in YOUR browser (localStorage), sent only per-request to the stateless executor. Never
              stored server-side.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label className="font-mono text-[10px] tracking-widest text-zinc-500">KIND</Label>
              <Select value={kind} onValueChange={(v) => setKind(v as ChannelKind)}>
                <SelectTrigger className="mt-1 border-zinc-800 bg-zinc-900 font-mono text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="border-zinc-800 bg-zinc-950">
                  <SelectItem value="openai">OPENAI-COMPATIBLE (any /chat/completions)</SelectItem>
                  <SelectItem value="anthropic">ANTHROPIC (messages API)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="font-mono text-[10px] tracking-widest text-zinc-500">LABEL</Label>
              <Input
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="GROQ FREE / OPENROUTER / SILICONFLOW…"
                className="mt-1 h-8 border-zinc-800 bg-zinc-900 font-mono text-xs"
              />
            </div>
            <div>
              <Label className="font-mono text-[10px] tracking-widest text-zinc-500">
                BASE URL {kind === 'openai' ? '(default https://api.openai.com/v1)' : '(default https://api.anthropic.com)'}
              </Label>
              <Input
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                placeholder={kind === 'openai' ? 'https://api.groq.com/openai/v1' : 'https://api.anthropic.com'}
                className="mt-1 h-8 border-zinc-800 bg-zinc-900 font-mono text-xs"
              />
            </div>
            <div>
              <Label className="font-mono text-[10px] tracking-widest text-zinc-500">API KEY</Label>
              <Input
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="sk-…"
                className="mt-1 h-8 border-zinc-800 bg-zinc-900 font-mono text-xs"
              />
            </div>
            <div>
              <Label className="font-mono text-[10px] tracking-widest text-zinc-500">MODEL</Label>
              <Input
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder={kind === 'openai' ? 'llama-3.3-70b-versatile' : 'claude-sonnet-4-20250514'}
                className="mt-1 h-8 border-zinc-800 bg-zinc-900 font-mono text-xs"
              />
            </div>
            <Button onClick={add} className="w-full bg-cyan-100 font-mono text-xs font-bold tracking-widest text-zinc-950 hover:bg-cyan-200">
              ARM CHANNEL
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {channels.length === DEFAULT_CHANNELS.length && (
        <p className="mt-2 text-[10px] leading-relaxed text-zinc-600">
          Solo-core mode: misi tetap jalan penuh via Z-AI CORE. Tambah channel untuk failover & rotasi gratisan.
        </p>
      )}
    </section>
  )
}
