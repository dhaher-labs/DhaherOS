import ZAI from 'z-ai-web-dev-sdk'
import type { AgentId, ChannelKind, LLMChannel, StreamEvent } from './types'

// ── BLACKHORNET NEXUS — serverless stream + LLM router helpers ──────────
// OmniRoute doctrine built in: never stop at one provider. Channels are
// tried in order; failures cascade to the next (agent-reach failover).
// Every route is a pure function of its request → Vercel-safe.

export type Send = (e: StreamEvent) => void

export function sseFrame(e: unknown): string {
  return `data: ${JSON.stringify(e)}\n\n`
}

export function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms))
}

// Typewriter emitter — SDK returns complete text; we stream it back as
// deltas so the browser feed renders live agent output.
export async function emitText(send: Send, agent: AgentId, text: string, chunk = 56, delay = 10): Promise<void> {
  send({ t: 'agent_start', agent })
  if (!text) text = '(silent — no output)'
  for (let i = 0; i < text.length; i += chunk) {
    send({ t: 'delta', agent, text: text.slice(i, i + chunk) })
    await sleep(delay)
  }
  send({ t: 'agent_end', agent })
}

export async function emitBrief(send: Send, agent: AgentId, text: string): Promise<void> {
  send({ t: 'agent_start', agent })
  send({ t: 'delta', agent, text })
  send({ t: 'agent_end', agent })
}

export function asRecord(v: unknown): Record<string, unknown> | null {
  return typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : null
}

export function str(v: unknown): string {
  return typeof v === 'string' ? v : ''
}

export function htmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim()
}

// Tolerant JSON extraction — models wrap JSON in prose/fences.
export function extractJson<T>(text: string): T | null {
  if (!text) return null
  const candidates: string[] = []
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i)
  if (fence) candidates.push(fence[1].trim())
  const obj = text.match(/\{[\s\S]*\}/)
  if (obj) candidates.push(obj[0])
  const arr = text.match(/\[[\s\S]*\]/)
  if (arr) candidates.push(arr[0])
  candidates.push(text.trim())
  for (const c of candidates) {
    try {
      return JSON.parse(c) as T
    } catch {
      continue
    }
  }
  return null
}

export interface ConsensusOut {
  score: number
  verdict: string
  dissent: string
}

export function parseConsensus(raw: string): ConsensusOut {
  const parsed = extractJson<Partial<ConsensusOut>>(raw)
  const score = Math.max(0, Math.min(100, Math.round(Number(parsed?.score ?? 50)) || 0))
  const verdict = (
    parsed?.verdict ??
    raw.replace(/```json[\s\S]*?```/gi, '').trim().slice(0, 200) ||
    'Council adjourned.'
  ).slice(0, 300)
  const dissent = (parsed?.dissent ?? '').slice(0, 300)
  return { score, verdict, dissent }
}

// atlas-gic Darwinian ledger injection
export function weightLine(weights: Record<AgentId, number> | undefined, agent: AgentId): string {
  const w = weights?.[agent] ?? 1
  const tier = w >= 1.4 ? 'ELITE' : w >= 1.0 ? 'STANDARD' : w >= 0.7 ? 'PROBATION' : 'ENDANGERED'
  return `[DARWINIAN LEDGER] Your reliability weight: ${w.toFixed(2)}/2.5 (${tier}). Evidence-backed output raises it; weak output lowers it.`
}

// hermes/a-evolve lesson injection
export function lessonsBlock(lessons: string[] | undefined): string {
  if (!lessons || lessons.length === 0) return ''
  return `[LESSONS FROM PRIOR MISSIONS — apply these]\n${lessons.map((l) => `- ${l}`).join('\n')}`
}

// ── LLM CHANNEL ROUTER (OmniRoute fusion) ───────────────────────────────

export interface ChannelAttempt {
  id: string
  label: string
  kind: ChannelKind
  status: 'ok' | 'fail'
  error?: string
  ms: number
}

export const FALLBACK_ZAI_CHANNEL: LLMChannel = {
  id: 'zai-core',
  kind: 'zai',
  label: 'Z-AI CORE',
  enabled: true,
  locked: true,
}

async function chatZai(sys: string, user: string): Promise<string> {
  const zai = await ZAI.create()
  const completion = await zai.chat.completions.create({
    messages: [
      { role: 'assistant', content: sys },
      { role: 'user', content: user },
    ],
    thinking: { type: 'disabled' },
  })
  return completion.choices[0]?.message?.content ?? ''
}

async function chatOpenAI(ch: LLMChannel, sys: string, user: string): Promise<string> {
  const base = (ch.baseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '')
  const res = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${ch.apiKey ?? ''}`,
    },
    body: JSON.stringify({
      model: ch.model || 'gpt-4o-mini',
      messages: [
        { role: 'system', content: sys },
        { role: 'user', content: user },
      ],
      temperature: 0.7,
    }),
    signal: AbortSignal.timeout(55_000),
  })
  if (!res.ok) throw new Error(`openai-compat HTTP ${res.status}`)
  const j = asRecord(await res.json())
  const choices = Array.isArray(j?.choices) ? j.choices : []
  const first = asRecord(choices[0])
  const msg = first ? asRecord(first.message) : null
  return msg ? str(msg.content) : ''
}

async function chatAnthropic(ch: LLMChannel, sys: string, user: string): Promise<string> {
  const base = (ch.baseUrl || 'https://api.anthropic.com').replace(/\/+$/, '')
  const res = await fetch(`${base}/v1/messages`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': ch.apiKey ?? '',
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: ch.model || 'claude-sonnet-4-20250514',
      max_tokens: 4096,
      system: sys,
      messages: [{ role: 'user', content: user }],
    }),
    signal: AbortSignal.timeout(55_000),
  })
  if (!res.ok) throw new Error(`anthropic HTTP ${res.status}`)
  const j = asRecord(await res.json())
  const content = Array.isArray(j?.content) ? j.content : []
  return content
    .map((b) => asRecord(b))
    .filter((b): b is Record<string, unknown> => !!b && b.type === 'text')
    .map((b) => str(b.text))
    .join('')
}

export async function chatRouted(params: {
  channels: LLMChannel[] | undefined
  sys: string
  user: string
  onAttempt?: (a: ChannelAttempt) => void
}): Promise<{ text: string; attempts: ChannelAttempt[] }> {
  const list = params.channels && params.channels.length > 0 ? params.channels : [FALLBACK_ZAI_CHANNEL]
  const enabled = list.filter((c) => c.enabled !== false)
  const attempts: ChannelAttempt[] = []

  for (const ch of enabled) {
    const t0 = Date.now()
    try {
      let text = ''
      if (ch.kind === 'zai') text = await chatZai(params.sys, params.user)
      else if (ch.kind === 'openai') text = await chatOpenAI(ch, params.sys, params.user)
      else text = await chatAnthropic(ch, params.sys, params.user)
      if (!text.trim()) throw new Error('empty response')
      const attempt: ChannelAttempt = { id: ch.id, label: ch.label, kind: ch.kind, status: 'ok', ms: Date.now() - t0 }
      attempts.push(attempt)
      params.onAttempt?.(attempt)
      return { text, attempts }
    } catch (err) {
      const attempt: ChannelAttempt = {
        id: ch.id,
        label: ch.label,
        kind: ch.kind,
        status: 'fail',
        error: err instanceof Error ? err.message : String(err),
        ms: Date.now() - t0,
      }
      attempts.push(attempt)
      params.onAttempt?.(attempt)
    }
  }
  throw new Error('ALL CHANNELS DOWN — no LLM route available (check CHANNELS panel)')
}

// ── SELF-BUILD organ parsing (mue-x / a-evolve pattern) ─────────────────

export interface OrganSpec {
  name: string
  purpose: string
  code: string
  expect: string
}

export function parseOrgan(raw: string): OrganSpec {
  const name = raw.match(/NAME:\s*(.+)/)?.[1]?.trim().slice(0, 48) || 'organ'
  const purpose = raw.match(/PURPOSE:\s*(.+)/)?.[1]?.trim().slice(0, 200) || ''
  const code = raw.match(/```(?:js|javascript)\n([\s\S]*?)```/)?.[1]?.trim() ?? ''
  const expect = raw.match(/EXPECT:\s*([\s\S]*?)$/)?.[1]?.trim().slice(0, 300) ?? ''
  return { name, purpose, code, expect }
}
