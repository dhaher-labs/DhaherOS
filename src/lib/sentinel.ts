'use client'

import { create } from 'zustand'
import { useNexus } from './store'
import { runMission, abortMission } from './runner'
import { useVault, AUTOLOCK_MS } from './vault'
import { AGENT_MAP } from './agents'
import { extractJson } from './json'
import type { AgentId, MissionMode, StreamEvent } from './types'

// ── BLACKHORNET NEXUS — SENTINEL DAEMON (immortal watchdog core) ─────────
// BlackHornet-colony lineage: the immortal daemon that boots the hive and
// never sleeps. Fused duties, all client-side (stlite law — the browser is
// the runtime):
//   WATCHDOG     — heartbeat tick, stall detection, crash detection
//   AUTO-RESTART — relaunches crashed missions with cooldown + attempt cap
//   SELF-WATCH   — channel-health degradation sweep, vault auto-lock sweep
//   SELF-PROMPT  — introspection cycle: rewrites its own operating directives
//   SYMBIOSIS    — mentor→apprentice upgrade laps: strong seats teach weak
//                  seats, nonstop, so the whole ecosystem rises together

const TICK_MS = 2_000
const STALL_MS = 90_000 // no feed heartbeat for 90s while running → stall
const MAX_RESTART_STREAK = 3
const RESTART_COOLDOWN_MS = 8_000
const SELF_PROMPT_EVERY = 2 // introspect after every N completed missions
const SYMBIOSIS_INTERVAL_MS = 4 * 60_000 // idle ecosystem → upgrade lap
const CHANNEL_FAIL_ALERT = 3

export type WatchLevel = 'info' | 'warn' | 'action' | 'self'

export interface WatchEntry {
  id: string
  ts: number
  level: WatchLevel
  text: string
}

const SENTINEL_TAG: Record<WatchLevel, string> = {
  info: 'SENTINEL',
  warn: 'SENTINEL ⚠',
  action: 'SENTINEL ▸ ACTION',
  self: 'SENTINEL ◈ SELF',
}

// runtime-only pulse (never persisted — persistence is for evidence, not noise)
interface PulseState {
  bootedAt: number | null
  lastBeat: number
  beats: number
  watchlog: WatchEntry[]
  pendingRestart: { objective: string; mode: MissionMode; at: number; attempt: number } | null
  metaBusy: boolean
  boot: () => void
  beat: () => void
  log: (level: WatchLevel, text: string) => void
  setPending: (p: PulseState['pendingRestart']) => void
  setMetaBusy: (b: boolean) => void
}

export const usePulse = create<PulseState>()((set) => ({
  bootedAt: null,
  lastBeat: 0,
  beats: 0,
  watchlog: [],
  pendingRestart: null,
  metaBusy: false,
  boot: () => set({ bootedAt: Date.now(), lastBeat: Date.now() }),
  beat: () => set((s) => ({ lastBeat: Date.now(), beats: s.beats + 1 })),
  log: (level, text) =>
    set((s) => ({ watchlog: [...s.watchlog, { id: uid(), ts: Date.now(), level, text }].slice(-120) })),
  setPending: (pendingRestart) => set({ pendingRestart }),
  setMetaBusy: (metaBusy) => set({ metaBusy }),
}))

// ── module state ─────────────────────────────────────────────────────────
let timer: ReturnType<typeof setInterval> | null = null
let lastFeedTs = Date.now()
let handledMissionId: string | null = null
let stallMissionId: string | null = null
let restartStreak = 0
const warnedChannels = new Set<string>()
let symbiosisClock = Date.now()

function uid(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `s-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}

function watch(level: WatchLevel, text: string): void {
  usePulse.getState().log(level, text)
  useNexus.setState((s) => ({
    feed: [...s.feed, { id: uid(), kind: 'system', label: SENTINEL_TAG[level], text, ts: Date.now() }].slice(-400),
  }))
}

// ── direct-agent chat (SSE over /api/chat, stateless) ────────────────────
async function nexusChat(agentId: AgentId, prompt: string): Promise<string> {
  const s = useNexus.getState()
  const res = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      agentId,
      messages: [{ role: 'user', content: prompt }],
      lessons: s.lessons.slice(0, 5).map((l) => l.text),
      weights: s.weights,
      channels: s.channels.filter((c) => c.enabled),
    }),
  })
  if (!res.ok || !res.body) throw new Error(`uplink HTTP ${res.status}`)
  const reader = res.body.getReader()
  const dec = new TextDecoder()
  let buf = ''
  let out = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    buf += dec.decode(value, { stream: true })
    const parts = buf.split('\n\n')
    buf = parts.pop() ?? ''
    for (const raw of parts) {
      const line = raw.trim()
      if (!line.startsWith('data:')) continue
      try {
        const ev = JSON.parse(line.slice(5).trim()) as StreamEvent
        if (ev.t === 'delta') out += ev.text
      } catch {
        /* malformed frame — skip */
      }
    }
  }
  return out
}

// ── SELF-PROMPT cycle: the Nexus rewrites its own directives ─────────────
export async function runSelfPrompt(): Promise<number> {
  const pulse = usePulse.getState()
  if (pulse.metaBusy) return 0
  pulse.setMetaBusy(true)
  const nx = useNexus.getState()
  try {
    const weightTable = Object.entries(nx.weights)
      .map(([a, w]) => `${a} ${w.toFixed(2)}`)
      .join(' · ')
    const crashLines = nx.sentinel.crashLog
      .slice(0, 3)
      .map((c) => `- [${c.mode}] "${c.objective.slice(0, 80)}" → ${c.reason}`)
      .join('\n')
    const lessonLines = nx.lessons
      .slice(0, 6)
      .map((l) => `- ${l.text}`)
      .join('\n')
    const existing = nx.sentinel.directives
      .slice(0, 8)
      .map((d) => `- ${d.text}`)
      .join('\n')

    const prompt = [
      'SELF-PROMPT CYCLE — the BlackHornet Nexus introspects and upgrades ITSELF.',
      `DARWINIAN WEIGHTS: ${weightTable}`,
      lessonLines ? `RECENT LESSONS:\n${lessonLines}` : 'RECENT LESSONS: (none yet)',
      crashLines ? `RECENT CRASHES:\n${crashLines}` : 'RECENT CRASHES: (none)',
      existing ? `EXISTING DIRECTIVES (do not repeat):\n${existing}` : 'EXISTING DIRECTIVES: (none)',
      'Write 2-3 NEW operational directives that concretely change how the NEXT missions execute (prompting discipline, recon depth, debate rigor, sandbox usage, failure avoidance).',
      'Output ONLY this JSON block:',
      '```json',
      '{"directives":[{"text":"<imperative directive, max 140 chars>","evidence":"<why — cite weights/lessons/crashes above, max 140 chars>"}]}',
      '```',
    ].join('\n\n')

    const raw = await nexusChat('evolver', prompt)
    const parsed = extractJson<{ directives?: { text?: string; evidence?: string }[] }>(raw)
    const items = (parsed?.directives ?? [])
      .filter((d): d is { text: string; evidence: string } => !!d && typeof d.text === 'string' && d.text.length > 8)
      .slice(0, 3)
      .map((d) => ({
        text: d.text.slice(0, 180),
        evidence: (d.evidence ?? '').slice(0, 180),
        origin: 'self-prompt' as const,
      }))
    if (items.length > 0) {
      useNexus.getState().addDirectives(items)
      watch('self', `SELF-PROMPT complete — ${items.length} directive(s) written into the genome; every future mission now inherits them`)
    } else {
      watch('warn', 'SELF-PROMPT produced no parsable directives — cycle skipped')
    }
    useNexus.getState().recordSelfPrompt()
    return items.length
  } catch (err) {
    watch('warn', `SELF-PROMPT failed: ${err instanceof Error ? err.message : String(err)}`)
    return 0
  } finally {
    usePulse.getState().setMetaBusy(false)
  }
}

// ── SYMBIOSIS lap: strongest seat mentors the weakest — nonstop upgrade ──
export async function runSymbiosisLap(): Promise<boolean> {
  const pulse = usePulse.getState()
  if (pulse.metaBusy) return false
  pulse.setMetaBusy(true)
  try {
    const nx = useNexus.getState()
    const ids = Object.keys(nx.weights) as AgentId[]
    if (ids.length === 0) return false
    let mentor: AgentId = ids[0]
    let apprentice: AgentId = ids[0]
    for (const id of ids) {
      if (nx.weights[id] > nx.weights[mentor]) mentor = id
      if (nx.weights[id] < nx.weights[apprentice]) apprentice = id
    }
    if (mentor === apprentice) {
      // flat ledger — pick a canonical pairing so the lap still teaches
      apprentice = 'scout'
      mentor = 'strategist'
    }
    const mDef = AGENT_MAP[mentor]
    const aDef = AGENT_MAP[apprentice]
    const lessonLines = nx.lessons
      .slice(0, 6)
      .map((l) => `- ${l.text}`)
      .join('\n')

    const prompt = [
      'SYMBIOSIS LAP — cross-agent upgrade protocol of the BlackHornet Nexus. The ecosystem rises together or not at all.',
      `You are ${mDef.codename} (${mDef.role}), weight ${nx.weights[mentor].toFixed(2)} — the strongest seat this lap.`,
      `APPRENTICE: ${aDef.codename} (${aDef.role}), weight ${nx.weights[apprentice].toFixed(2)}. Current duties: ${aDef.skills.join(', ')}.`,
      lessonLines ? `SHARED LESSON POOL:\n${lessonLines}` : 'SHARED LESSON POOL: (none yet)',
      `Write ONE operational directive that transfers your strongest working habit to ${aDef.codename} so their next missions measurably improve. Be specific to their role (${aDef.role}).`,
      'Output ONLY this JSON block:',
      '```json',
      `{"directives":[{"text":"<directive addressed to the apprentice, max 140 chars>","evidence":"mentor ${mDef.codename} → apprentice ${aDef.codename}: <why this upgrades them, max 140 chars>"}]}`,
      '```',
    ].join('\n\n')

    const raw = await nexusChat(mentor, prompt)
    const parsed = extractJson<{ directives?: { text?: string; evidence?: string }[] }>(raw)
    const items = (parsed?.directives ?? [])
      .filter((d): d is { text: string; evidence: string } => !!d && typeof d.text === 'string' && d.text.length > 8)
      .slice(0, 1)
      .map((d) => ({
        text: d.text.slice(0, 180),
        evidence: (d.evidence ?? '').slice(0, 180),
        origin: 'symbiosis' as const,
      }))
    if (items.length > 0) {
      useNexus.getState().addDirectives(items)
      // tiny apprenticeship bump — the ledger notices mentorship
      useNexus.getState().bumpWeight(apprentice, 0.01)
      watch('self', `SYMBIOSIS LAP — ${mDef.codename} mentored ${aDef.codename}; upgrade directive absorbed into the genome`)
    } else {
      watch('warn', `SYMBIOSIS LAP — ${mDef.codename} → ${aDef.codename} produced no parsable directive`)
    }
    useNexus.getState().recordSymbiosis()
    symbiosisClock = Date.now()
    return items.length > 0
  } catch (err) {
    watch('warn', `SYMBIOSIS LAP failed: ${err instanceof Error ? err.message : String(err)}`)
    return false
  } finally {
    usePulse.getState().setMetaBusy(false)
  }
}

// ── the watchdog tick ────────────────────────────────────────────────────
function tick(): void {
  const pulse = usePulse.getState()
  pulse.beat()
  const nx = useNexus.getState()

  if (!nx.sentinel.enabled) return

  // SELF-WATCH: vault auto-lock sweep
  if (useVault.getState().sweepLock()) {
    watch('info', `VAULT auto-locked after ${Math.round(AUTOLOCK_MS / 60_000)}m inactivity — key material purged from memory`)
  }

  const m = nx.mission

  // mission transition handling (one-shot per mission id)
  if (m && m.status !== 'running' && m.id !== handledMissionId) {
    handledMissionId = m.id
    // a stall-severed stream aborts the mission — but it is a CRASH, not an
    // operator break: reroute it through the crash/auto-restart path
    const stallCrash = m.status === 'aborted' && m.id === stallMissionId
    if (stallCrash) stallMissionId = null
    if (m.status === 'completed') {
      restartStreak = 0
      pulse.setPending(null)
      nx.noteMissionDone()
    } else if (m.status === 'aborted' && !stallCrash) {
      restartStreak = 0
      pulse.setPending(null)
    } else if (m.status === 'failed' || stallCrash) {
      restartStreak += 1
      const failItem = [...nx.feed].reverse().find((f) => f.kind === 'error' || f.label === 'MISSION FAILED')
      const reason = (failItem?.text ?? 'unknown failure').slice(0, 140)
      const canRestart = nx.sentinel.autoRestart && restartStreak <= MAX_RESTART_STREAK
      nx.recordCrash({
        id: uid(),
        objective: m.objective,
        mode: m.mode,
        reason,
        at: Date.now(),
        restarted: canRestart,
      })
      if (canRestart) {
        pulse.setPending({
          objective: m.objective,
          mode: m.mode,
          at: Date.now() + RESTART_COOLDOWN_MS,
          attempt: restartStreak,
        })
        watch('action', `crash detected (${reason.slice(0, 60)}) → AUTO-RESTART #${restartStreak} queued in ${RESTART_COOLDOWN_MS / 1000}s`)
      } else {
        watch('warn', `crash detected — restart cap (${MAX_RESTART_STREAK}) reached — operator attention required`)
      }
    }
  }

  // running mission: stall watchdog
  if (m && m.status === 'running') {
    symbiosisClock = Date.now()
    if (Date.now() - lastFeedTs > STALL_MS) {
      nx.recordStall()
      stallMissionId = m.id
      watch('warn', `STALL — no feed heartbeat for ${Math.round(STALL_MS / 1000)}s — severing dead stream (auto-restart will follow)`)
      abortMission()
    }
    return // no meta-ops while a mission is live
  }

  // pending auto-restart launch
  const pending = pulse.pendingRestart
  if (pending && Date.now() >= pending.at) {
    pulse.setPending(null)
    nx.recordRestart()
    watch('action', `AUTO-RESTART #${pending.attempt} launching — ${pending.mode.toUpperCase()} — "${pending.objective.slice(0, 60)}"`)
    void runMission(pending.objective, pending.mode)
    return
  }

  // SELF-PROMPT cycle (introspection after every N missions)
  if (nx.sentinel.missionsSincePrompt >= SELF_PROMPT_EVERY && !usePulse.getState().metaBusy) {
    void runSelfPrompt()
    return
  }

  // SYMBIOSIS idle lap
  if (Date.now() - symbiosisClock >= SYMBIOSIS_INTERVAL_MS && !usePulse.getState().metaBusy) {
    void runSymbiosisLap()
  }

  // SELF-WATCH: channel degradation sweep
  for (const [id, h] of Object.entries(nx.channelHealth)) {
    if (h.fail >= CHANNEL_FAIL_ALERT && h.lastStatus === 'fail' && !warnedChannels.has(id)) {
      warnedChannels.add(id)
      const label = nx.channels.find((c) => c.id === id)?.label ?? id
      watch('warn', `channel ${label} degraded (${h.fail} consecutive failures${h.lastError ? ` — ${h.lastError}` : ''}) — traffic failover active`)
    }
  }
}

// ── boot — call once after mount; idempotent ─────────────────────────────
export function bootSentinel(): void {
  if (timer) return
  const env = useNexus.getState()
  usePulse.getState().boot()
  symbiosisClock = Date.now()

  // track feed heartbeat for stall detection
  lastFeedTs = Date.now()
  useNexus.subscribe((s) => {
    const last = s.feed[s.feed.length - 1]
    if (last) lastFeedTs = Math.max(lastFeedTs, last.ts)
  })

  // hydrate vault envelope status (ciphertext exists but key never persists)
  if (typeof window !== 'undefined' && localStorage.getItem('blackhornet-vault-v1')) {
    useVault.setState({ status: 'locked' })
  }

  timer = setInterval(tick, TICK_MS)
  const d = env.sentinel.directives.length
  watch(
    'info',
    `SENTINEL daemon online — 2s heartbeat · stall watchdog armed · auto-restart ${env.sentinel.autoRestart ? 'ON' : 'OFF'} · genome carries ${d} directive(s)`,
  )
}

export function formatDuration(ms: number): string {
  const s = Math.floor(ms / 1000)
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m ${s % 60}s`
  return `${Math.floor(m / 60)}h ${m % 60}m`
}
