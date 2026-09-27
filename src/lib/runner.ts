'use client'

import { useNexus } from './store'
import { MODE_PHASES, PHASES } from './phases'
import { AGENT_MAP } from './agents'
import type {
  MissionContext,
  MissionMode,
  OrganRecord,
  PhaseId,
  SandboxResult,
  StreamEvent,
} from './types'

// ── BLACKHORNET NEXUS — Mission Runner v2 ───────────────────────────────
// looperators executable-edge semantics, browser-side: the client walks
// the phase graph, the server streams stateless phase executions over SSE.
// The SANDBOX phase never touches the server — the browser executes the
// forged organ in a Web Worker (own device, own body, stlite law).
// open-multi-agent run journal kept for every mission.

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

// ── BROWSER SANDBOX (openfang / mue-x: own device, own body) ────────────

const WORKER_SRC = `
self.onmessage = function (e) {
  var logs = []
  function fmt(a) { try { return typeof a === 'string' ? a : JSON.stringify(a) } catch (_) { return String(a) } }
  var cons = {
    log: function () { logs.push(Array.prototype.map.call(arguments, fmt).join(' ')) },
    info: function () { logs.push(Array.prototype.map.call(arguments, fmt).join(' ')) },
    warn: function () { logs.push('[warn] ' + Array.prototype.map.call(arguments, fmt).join(' ')) },
    error: function () { logs.push('[error] ' + Array.prototype.map.call(arguments, fmt).join(' ')) },
  }
  try {
    var fn = new Function('console', '"use strict";' + e.data.code + '\\nreturn typeof main === "function" ? main(' + JSON.stringify(e.data.input ?? {}) + ') : undefined')
    var result = fn(cons)
    var out = undefined
    if (result !== undefined) {
      try { out = JSON.stringify(result) } catch (_) { out = String(result) }
    }
    self.postMessage({ ok: true, logs: logs, result: out })
  } catch (err) {
    self.postMessage({ ok: false, logs: logs, error: String((err && err.message) || err) })
  }
}
`

export function runSandbox(code: string, input: unknown = {}, timeoutMs = 6000): Promise<SandboxResult> {
  return new Promise((resolve) => {
    const t0 = Date.now()
    let worker: Worker | null = null
    const url = URL.createObjectURL(new Blob([WORKER_SRC], { type: 'application/javascript' }))
    const timer = setTimeout(() => {
      worker?.terminate()
      URL.revokeObjectURL(url)
      resolve({ ok: false, logs: [], error: `sandbox timeout ${timeoutMs / 1000}s — organ terminated`, ms: Date.now() - t0 })
    }, timeoutMs)

    try {
      worker = new Worker(url)
      worker.onmessage = (e: MessageEvent) => {
        clearTimeout(timer)
        worker?.terminate()
        URL.revokeObjectURL(url)
        const d = (e.data ?? {}) as { ok?: boolean; logs?: string[]; result?: string; error?: string }
        resolve({
          ok: !!d.ok,
          logs: Array.isArray(d.logs) ? d.logs.slice(0, 30) : [],
          result: d.result,
          error: d.error,
          ms: Date.now() - t0,
        })
      }
      worker.onerror = (e) => {
        clearTimeout(timer)
        worker?.terminate()
        URL.revokeObjectURL(url)
        resolve({ ok: false, logs: [], error: e.message || 'worker error', ms: Date.now() - t0 })
      }
      worker.postMessage({ code, input })
    } catch (err) {
      clearTimeout(timer)
      URL.revokeObjectURL(url)
      resolve({ ok: false, logs: [], error: `sandbox spawn failed: ${err instanceof Error ? err.message : String(err)}`, ms: Date.now() - t0 })
    }
  })
}

// ── PHASE EXECUTION (server phases over SSE) ────────────────────────────

async function runPhase(
  phase: PhaseId,
  objective: string,
  context: MissionContext,
  signal: AbortSignal,
): Promise<Partial<MissionContext>> {
  const s = useNexus.getState()
  const channels = s.channels.filter((c) => c.enabled)
  const res = await fetch('/api/phase', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      phase,
      mode: s.mission?.mode ?? 'quick',
      objective,
      context,
      // hermes lesson injection + SENTINEL self-prompt directives: the genome
      // the daemon wrote for itself is inherited by every future phase
      lessons: [
        ...(s.settings.lessonsEnabled ? s.lessons.slice(0, 5).map((l) => l.text) : []),
        ...s.sentinel.directives.slice(0, 5).map((d) => `[SELF-DIRECTIVE] ${d.text}`),
      ],
      weights: s.weights,
      channels,
    }),
    signal,
  })

  if (!res.ok || !res.body) {
    let detail = `HTTP ${res.status}`
    try {
      const j = (await res.json()) as { error?: string }
      if (j.error) detail = j.error
    } catch {
      /* body not json */
    }
    throw new Error(`CORE BUS rejected phase ${phase} — ${detail}`)
  }

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buf = ''
  const agentItems = new Map<string, string>()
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
          st.pushFeed({ id, kind: 'tool', agent: ev.agent, label: ev.label, detail: ev.detail, status: ev.status, ts: Date.now() })
        } else {
          const id = toolItems.get(key)
          if (id) {
            st.updateFeed(id, { status: ev.status, detail: ev.detail ?? undefined })
          } else {
            st.pushFeed({ id: uid(), kind: 'tool', agent: ev.agent, label: ev.label, detail: ev.detail, status: ev.status, ts: Date.now() })
          }
        }
        break
      }
      case 'channel': {
        st.pushFeed({
          id: uid(),
          kind: 'channel',
          label: `⇄ ${ev.label}`,
          text: ev.status === 'ok' ? 'route ok' : 'route down — failing over',
          detail: ev.detail,
          status: ev.status,
          ts: Date.now(),
        })
        st.recordChannelHealth(ev.id, ev.status, ev.status === 'fail' ? ev.detail : undefined)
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
        if (ev.key === 'forge') st.patchContext({ forge: ev.value as MissionContext['forge'] })
        if (ev.key === 'sandbox') st.patchContext({ sandbox: ev.value as MissionContext['sandbox'] })
        if (ev.key === 'evaluate') st.patchContext({ evaluate: ev.value as MissionContext['evaluate'] })
        if (ev.key === 'review') st.patchContext({ review: ev.value as MissionContext['review'] })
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

  return ctx
}

// ── SANDBOX PHASE (pure client — no server involved) ────────────────────

async function runSandboxPhase(): Promise<Partial<MissionContext>> {
  const st = useNexus.getState()
  const organ = st.mission?.context.forge
  if (!organ?.code) throw new Error('no forged organ in scope — sandbox skipped')

  st.pushFeed({
    id: uid(),
    kind: 'phase',
    phase: 'sandbox',
    label: '▸ SANDBOX — own device, own body',
    text: `executing organ "${organ.name}" in browser worker (6s ceiling)`,
    ts: Date.now(),
  })

  const result = await runSandbox(organ.code)
  st.pushFeed({
    id: uid(),
    kind: 'tool',
    agent: 'architect',
    label: `sandbox · ${organ.name}`,
    status: result.ok ? 'ok' : 'fail',
    detail: result.ok
      ? `${result.ms}ms — return: ${(result.result ?? 'void').slice(0, 80)}`
      : (result.error ?? 'execution failed').slice(0, 120),
    ts: Date.now(),
  })
  for (const line of result.logs.slice(0, 8)) {
    st.pushFeed({ id: uid(), kind: 'system', label: 'SANDBOX OUT', text: line, ts: Date.now() })
  }
  return { sandbox: result }
}

// ── MISSION LOOP (queue with evolutionary retry — looperators edge) ─────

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
    text: `Mission accepted — mode ${mode.toUpperCase()} — unit deploying (${store.channels.filter((c) => c.enabled).length} LLM channel(s) armed)`,
    ts: Date.now(),
  })

  const journal: string[] = [
    `[${iso(t0)}] MISSION ${missionId} start mode=${mode}`,
    `[${iso(t0)}] objective=${objective}`,
  ]
  const basePhases = MODE_PHASES[mode]
  const queue: PhaseId[] = [...basePhases]
  const context: MissionContext = {}
  let status: 'completed' | 'aborted' | 'failed' = 'completed'
  let retried = false
  let i = 0

  try {
    while (i < queue.length) {
      if (signal.aborted) throw new DOMException('aborted', 'AbortError')
      const phaseId = queue[i]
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

      const out =
        phaseId === 'sandbox'
          ? await runSandboxPhase()
          : await runPhase(phaseId, objective, { ...context }, signal)

      Object.assign(context, out)
      journal.push(`[${iso(Date.now())}] phase=${phaseId} done`)

      // evolutionary retry: weak organ gets one fix-and-reforge lap (a-evolve)
      if (phaseId === 'evaluate' && context.evaluate?.retry && !retried) {
        retried = true
        queue.splice(i + 1, 0, 'forge', 'sandbox', 'evaluate')
        useNexus.getState().pushFeed({
          id: uid(),
          kind: 'system',
          label: 'EVOLUTION LAP',
          text: 'organ rejected — reforge with fix hint (one retry)',
          ts: Date.now(),
        })
        journal.push(`[${iso(Date.now())}] evolution lap: reforge ordered`)
      }

      i++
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
    // merge BOTH context surfaces: the store copy (patched via ctx events)
    // and the local accumulator (phase returns incl. client-side sandbox).
    // Local wins — it is the complete execution picture.
    const ctx: MissionContext = { ...(st.mission?.context ?? {}), ...context }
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

    // ── GENOME: surviving organs enter the body (mue-x self-write doctrine) ──
    if (status === 'completed' && ctx.forge?.code && ctx.sandbox?.ok) {
      const organ: OrganRecord = {
        id: uid(),
        name: ctx.forge.name,
        purpose: ctx.forge.purpose,
        code: ctx.forge.code,
        expect: ctx.forge.expect,
        grade: ctx.evaluate?.grade ?? 60,
        sandboxOk: true,
        createdAt: Date.now(),
      }
      st.addOrgan(organ)
      st.pushFeed({
        id: uid(),
        kind: 'system',
        label: 'GENOME UPDATED',
        text: `organ "${organ.name}" (grade ${organ.grade}) absorbed — runnable from MEMORY › GENOME`,
        ts: Date.now(),
      })
    }

    // ── EVOLUTION LOOP (atlas-gic Darwinian ledger + a-evolve distillation) ──
    if (status === 'completed') {
      if (ctx.review?.lessons?.length) st.addLessons(ctx.review.lessons)
      const grade = ctx.review?.grade
      const consensus = ctx.consensus
      let delta = 0
      if (typeof grade === 'number') delta += grade >= 70 ? 0.04 : grade < 40 ? -0.06 : 0
      if (consensus) delta += consensus.score >= 70 ? 0.02 : consensus.score < 40 ? -0.03 : 0
      if (delta !== 0) {
        const usedAgents = new Set(queue.map((p) => PHASES[p].agent))
        for (const a of usedAgents) st.bumpWeight(a, delta)
        st.pushFeed({
          id: uid(),
          kind: 'system',
          label: 'DARWINIAN LEDGER UPDATED',
          text: `Council weights ${delta > 0 ? '+' : ''}${delta.toFixed(2)} — applied to ${usedAgents.size} agents`,
          ts: Date.now(),
        })
      }
    }
    controller = null
  }
}
