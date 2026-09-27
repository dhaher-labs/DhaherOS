'use client'

import { useNexus } from './store'
import { MODE_PHASES, PHASES } from './phases'
import { AGENT_MAP } from './agents'
import type {
  AgentId,
  MissionContext,
  MissionMode,
  PhaseId,
  StreamEvent,
} from './types'

// ── BLACKHORNET NEXUS — Mission Runner ──────────────────────────────────
// looperators executable-edge semantics, browser-side: the client walks the
// phase graph, the server streams stateless phase executions back over SSE.
// open-multi-agent run journal is kept for every mission.

let controller: AbortController | null = null

function uid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return `n-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}

function iso(t: number): string {
  return new Date(t).toISOString()
}

export function abortMission(): void {
  controller?.abort()
}

export function isMissionRunning(): boolean {
  return controller !== null
}

interface PhaseResult {
  ctx: Partial<MissionContext>
}

async function runPhase(
  phase: PhaseId,
  objective: string,
  context: MissionContext,
  signal: AbortSignal,
): Promise<PhaseResult> {
  const s = useNexus.getState()
  const res = await fetch('/api/phase', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      phase,
      mode: s.mission?.mode ?? 'quick',
      objective,
      context,
      lessons: s.settings.lessonsEnabled ? s.lessons.slice(0, 5).map((l) => l.text) : [],
      weights: s.weights,
    }),
    signal,
  })

  if (!res.ok || !res.body) {
    throw new Error(`CORE BUS rejected phase ${phase} — HTTP ${res.status}`)
  }

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buf = ''
  const agentItems = new Map<AgentId, string>()
  const toolItems = new Map<string, string>()
  const ctx: Partial<MissionContext> = {}

  const handle = (ev: StreamEvent) => {
    const st = useNexus.getState()
    switch (ev.t) {
      case 'phase':
        break
      case 'agent_start': {
        const a = AGENT_MAP[ev.agent]
        const id = uid()
        agentItems.set(ev.agent, id)
        st.pushFeed({
          id,
          kind: 'agent',
          agent: ev.agent,
          label: a.codename,
          text: '',
          ts: Date.now(),
          streaming: true,
        })
        break
      }
      case 'delta': {
        const id = agentItems.get(ev.agent)
        if (id) {
          const item = st.feed.find((f) => f.id === id)
          st.updateFeed(id, { text: (item?.text ?? '') + ev.text })
        }
        break
      }
      case 'agent_end': {
        const id = agentItems.get(ev.agent)
        if (id) st.updateFeed(id, { streaming: false })
        break
      }
      case 'tool': {
        const key = `${ev.agent}:${ev.label}`
        if (ev.status === 'running') {
          const id = uid()
          toolItems.set(key, id)
          st.pushFeed({
            id,
            kind: 'tool',
            agent: ev.agent,
            label: ev.label,
            detail: ev.detail,
            status: ev.status,
            ts: Date.now(),
          })
        } else {
          const id = toolItems.get(key)
          if (id) {
            st.updateFeed(id, { status: ev.status, detail: ev.detail ?? undefined })
          } else {
            st.pushFeed({
              id: uid(),
              kind: 'tool',
              agent: ev.agent,
              label: ev.label,
              detail: ev.detail,
              status: ev.status,
              ts: Date.now(),
            })
          }
        }
        break
      }
      case 'ctx': {
        ;(ctx as Record<string, unknown>)[ev.key] = ev.value
        if (ev.key === 'consensus') {
          const c = ev.value as MissionContext['consensus']
          st.patchContext({ consensus: c })
          if (c) {
            st.pushFeed({
              id: uid(),
              kind: 'consensus',
              label: `CONSENSUS — ${c.score}/100`,
              text: c.verdict + (c.dissent ? `\n⚖ preserved dissent: ${c.dissent}` : ''),
              ts: Date.now(),
            })
          }
        }
        if (ev.key === 'report') st.patchContext({ report: ev.value as string })
        break
      }
      case 'phase_done':
        break
      case 'error': {
        st.pushFeed({ id: uid(), kind: 'error', label: 'CORE BUS', text: ev.message, ts: Date.now() })
        throw new Error(ev.message)
      }
    }
  }

  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    buf += decoder.decode(value, { stream: true })
    const parts = buf.split('\n\n')
    buf = parts.pop() ?? ''
    for (const raw of parts) {
      const line = raw.trim()
      if (!line.startsWith('data:')) continue
      let ev: StreamEvent
      try {
        ev = JSON.parse(line.slice(5).trim()) as StreamEvent
      } catch {
        continue
      }
      handle(ev)
    }
  }

  return { ctx }
}

export async function runMission(objective: string, mode: MissionMode): Promise<void> {
  if (controller) return
  controller = new AbortController()
  const signal = controller.signal

  const t0 = Date.now()
  const missionId = uid()
  const store = useNexus.getState()
  store.beginMission(objective, mode, missionId)
  store.pushFeed({
    id: uid(),
    kind: 'system',
    label: 'UPLINK ESTABLISHED',
    text: `Mission accepted — mode ${mode.toUpperCase()} — objective: ${objective.slice(0, 120)}`,
    ts: Date.now(),
  })

  const journal: string[] = [`[${iso(t0)}] MISSION ${missionId} start mode=${mode}`, `[${iso(t0)}] objective=${objective}`]
  const phases = MODE_PHASES[mode]
  const context: MissionContext = {}
  let status: 'completed' | 'aborted' | 'failed' = 'completed'

  try {
    for (let i = 0; i < phases.length; i++) {
      if (signal.aborted) throw new DOMException('aborted', 'AbortError')
      const phaseId = phases[i]
      const def = PHASES[phaseId]
      useNexus.getState().setPhase(i, phaseId)
      useNexus.getState().pushFeed({
        id: uid(),
        kind: 'phase',
        phase: phaseId,
        label: `▸ ${def.label} — ${AGENT_MAP[def.agent].codename}`,
        text: def.desc,
        ts: Date.now(),
      })
      journal.push(`[${iso(Date.now())}] phase=${phaseId} agent=${def.agent} start`)

      const out = await runPhase(phaseId, objective, { ...context }, signal)
      Object.assign(context, out.ctx)
      journal.push(`[${iso(Date.now())}] phase=${phaseId} done`)
    }
    useNexus.getState().pushFeed({
      id: uid(),
      kind: 'system',
      label: 'MISSION COMPLETE',
      text: `Duration ${((Date.now() - t0) / 1000).toFixed(1)}s — archived to memory core`,
      ts: Date.now(),
    })
  } catch (err) {
    if (signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
      status = 'aborted'
      useNexus.getState().pushFeed({
        id: uid(),
        kind: 'system',
        label: 'MISSION ABORTED',
        text: 'Operator break — partial results preserved',
        ts: Date.now(),
      })
      journal.push(`[${iso(Date.now())}] aborted by operator`)
    } else {
      status = 'failed'
      useNexus.getState().pushFeed({
        id: uid(),
        kind: 'system',
        label: 'MISSION FAILED',
        text: err instanceof Error ? err.message : String(err),
        ts: Date.now(),
      })
      journal.push(`[${iso(Date.now())}] failed: ${err instanceof Error ? err.message : String(err)}`)
    }
  } finally {
    const st = useNexus.getState()
    const ctx = st.mission?.context ?? context
    st.endMission(
      status,
      journal,
      status === 'completed'
        ? {
            report: ctx.report,
            consensus: ctx.consensus,
            lessons: ctx.review?.lessons,
          }
        : undefined,
    )

    // ── EVOLUTION LOOP (atlas-gic Darwinian ledger + a-evolve distillation) ──
    if (status === 'completed') {
      if (ctx.review?.lessons?.length) st.addLessons(ctx.review.lessons)
      const grade = ctx.review?.grade
      const consensus = ctx.consensus
      // weight delta: mission quality drives the whole council up/down
      let delta = 0
      if (typeof grade === 'number') delta += grade >= 70 ? 0.04 : grade < 40 ? -0.06 : 0
      if (consensus) delta += consensus.score >= 70 ? 0.02 : consensus.score < 40 ? -0.03 : 0
      if (delta !== 0) {
        for (const p of phases) st.bumpWeight(PHASES[p].agent, delta)
        st.pushFeed({
          id: uid(),
          kind: 'system',
          label: 'DARWINIAN LEDGER UPDATED',
          text: `Council weights ${delta > 0 ? '+' : ''}${delta.toFixed(2)} — applied to ${phases.length} agents`,
          ts: Date.now(),
        })
      }
    }
    controller = null
  }
}
