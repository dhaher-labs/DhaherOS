import ZAI from 'z-ai-web-dev-sdk'
import { AGENT_MAP } from '@/lib/agents'
import { MODE_PHASES, PHASES } from '@/lib/phases'
import {
  emitText,
  emitBrief,
  extractJson,
  parseConsensus,
  weightLine,
  lessonsBlock,
  htmlToText,
  asRecord,
  str,
  sseFrame,
  type Send,
} from '@/lib/server'
import type { PhasePayload, ReconSource } from '@/lib/types'

// ── BLACKHORNET NEXUS — Stateless Phase Executor ────────────────────────
// ONE request = ONE phase. The browser owns the mission state machine
// (stlite law: browser is the runtime); this route only executes a single
// scoped phase and streams it back as SSE. Scales to zero on Vercel.

export const runtime = 'nodejs'
export const maxDuration = 60
export const dynamic = 'force-dynamic'

const MAX_SOURCES = 8

interface SearchHit {
  name: string
  url: string
  snippet: string
  host_name: string
  date: string
}

export async function POST(req: Request) {
  let payload: PhasePayload
  try {
    payload = (await req.json()) as PhasePayload
  } catch {
    return Response.json({ error: 'bad payload' }, { status: 400 })
  }

  const { phase, mode, objective, context, lessons, weights } = payload
  if (!phase || !(phase in PHASES) || !objective || typeof objective !== 'string') {
    return Response.json({ error: 'invalid phase or objective' }, { status: 400 })
  }

  let zai: Awaited<ReturnType<typeof ZAI.create>>
  try {
    zai = await ZAI.create()
  } catch (err) {
    return Response.json(
      { error: `core offline: ${err instanceof Error ? err.message : String(err)}` },
      { status: 503 },
    )
  }

  const encoder = new TextEncoder()
  let dead = false

  async function chat(sys: string, user: string): Promise<string> {
    const completion = await zai.chat.completions.create({
      messages: [
        { role: 'assistant', content: sys },
        { role: 'user', content: user },
      ],
      thinking: { type: 'disabled' },
    })
    return completion.choices[0]?.message?.content ?? ''
  }

  async function execute(send: Send): Promise<void> {
    switch (phase) {
      case 'briefing':
        await briefing(send)
        break
      case 'recon':
        await recon(send)
        break
      case 'analysis':
        await analysis(send)
        break
      case 'debate':
        await debate(send)
        break
      case 'consensus':
        await consensus(send)
        break
      case 'synthesis':
        await synthesis(send)
        break
      case 'review':
        await review(send)
        break
    }
  }

  // ── BRIEFING — commander decomposes the mission (deer-flow lead agent) ──
  async function briefing(send: Send) {
    send({ t: 'phase', phase: 'briefing', label: 'BRIEFING' })
    const user = [
      `MISSION: ${objective}`,
      weightLine(weights, 'commander'),
      lessonsBlock(lessons),
    ]
      .filter(Boolean)
      .join('\n\n')
    const plan = await chat(AGENT_MAP.commander.system, user)
    await emitText(send, 'commander', plan)
    send({ t: 'ctx', key: 'plan', value: plan })
    send({ t: 'phase_done', phase: 'briefing', output: plan })
  }

  // ── RECON — scout runs the self-healing intel chain (agent-reach pattern)
  async function recon(send: Send) {
    send({ t: 'phase', phase: 'recon', label: 'RECON' })

    // 1 — plan 3 search vectors
    send({ t: 'tool', agent: 'scout', tool: 'query_plan', label: 'query_plan · intel vectors', status: 'running' })
    const planQ = await chat(
      'You produce web search queries. Output ONLY a JSON array of exactly 3 short, precise, diverse search queries for the mission. No commentary, no markdown.',
      `Mission: ${objective}\nPlan excerpt: ${(context.plan ?? '').slice(0, 1200)}`,
    )
    let queries: string[] = []
    const parsedQ = extractJson<string[]>(planQ)
    if (Array.isArray(parsedQ)) queries = parsedQ.filter((q) => typeof q === 'string' && q.length > 2)
    if (queries.length === 0) queries = [objective]
    queries = queries.slice(0, 3)
    send({
      t: 'tool',
      agent: 'scout',
      tool: 'query_plan',
      label: `query_plan · ${queries.length} vectors`,
      status: 'ok',
      detail: queries.join(' | ').slice(0, 160),
    })

    // 2 — search (preferred channel: web_search; failover = proceed with what we have)
    const hits: SearchHit[] = []
    for (const q of queries) {
      send({ t: 'tool', agent: 'scout', tool: 'web_search', label: `web_search · ${q.slice(0, 48)}`, status: 'running' })
      try {
        const res = await zai.functions.invoke('web_search', { query: q, num: 5 })
        const arr = Array.isArray(res) ? res : []
        for (const r of arr) {
          const rec = asRecord(r)
          if (!rec) continue
          hits.push({
            name: str(rec.name),
            url: str(rec.url),
            snippet: str(rec.snippet),
            host_name: str(rec.host_name),
            date: str(rec.date),
          })
        }
        send({
          t: 'tool',
          agent: 'scout',
          tool: 'web_search',
          label: `web_search · ${q.slice(0, 48)}`,
          status: 'ok',
          detail: `${arr.length} hits`,
        })
      } catch {
        send({
          t: 'tool',
          agent: 'scout',
          tool: 'web_search',
          label: `web_search · ${q.slice(0, 48)}`,
          status: 'fail',
          detail: 'channel down — failover',
        })
      }
    }

    // 3 — deep-read top sources (HeadlessX verb pattern, ego-lite structured I/O)
    const seen = new Set<string>()
    const uniq = hits.filter((h) => {
      if (!h.url || seen.has(h.url)) return false
      seen.add(h.url)
      return true
    })
    const sources: ReconSource[] = uniq.slice(0, MAX_SOURCES).map((h) => ({
      title: (h.name || h.host_name || 'source').slice(0, 120),
      url: h.url,
      snippet: h.snippet.slice(0, 260),
      host: h.host_name || 'unknown',
    }))

    const extracts: string[] = []
    for (const s of sources.slice(0, 2)) {
      send({ t: 'tool', agent: 'scout', tool: 'page_read', label: `page_read · ${s.host}`, status: 'running' })
      try {
        const r = await zai.functions.invoke('page_reader', { url: s.url })
        const rec = asRecord(r)
        const data = rec ? asRecord(rec.data) : null
        const html = data ? str(data.html) : ''
        const text = htmlToText(html).slice(0, 2200)
        if (text.length > 80) {
          extracts.push(`=== ${s.title} (${s.url}) ===\n${text}`)
          send({
            t: 'tool',
            agent: 'scout',
            tool: 'page_read',
            label: `page_read · ${s.host}`,
            status: 'ok',
            detail: `${text.length} chars extracted`,
          })
        } else {
          send({ t: 'tool', agent: 'scout', tool: 'page_read', label: `page_read · ${s.host}`, status: 'fail', detail: 'thin content' })
        }
      } catch {
        send({ t: 'tool', agent: 'scout', tool: 'page_read', label: `page_read · ${s.host}`, status: 'fail', detail: 'unreadable — fallback to snippet' })
      }
    }

    // 4 — digest
    const intel = [
      'RAW SEARCH INTEL:',
      ...sources.map((s, i) => `[${i + 1}] ${s.title} — ${s.host}${s.date ? ` (${s.date})` : ''}\n${s.snippet}`),
      extracts.length ? '\nPAGE EXTRACTS:\n' + extracts.join('\n\n') : '',
    ]
      .join('\n')
      .slice(0, 9000)

    const digest = await chat(
      AGENT_MAP.scout.system,
      [
        `MISSION: ${objective}`,
        weightLine(weights, 'scout'),
        lessonsBlock(lessons),
        intel || '(no intel channels returned data — report [UNKNOWN] gaps)',
      ].join('\n\n'),
    )
    await emitText(send, 'scout', digest)
    send({ t: 'ctx', key: 'recon', value: { digest, sources } })
    send({ t: 'phase_done', phase: 'recon', output: digest })
  }

  // ── ANALYSIS — analyst extracts signal (repowise evidence discipline) ──
  async function analysis(send: Send) {
    send({ t: 'phase', phase: 'analysis', label: 'ANALYSIS' })
    const user = [
      `MISSION: ${objective}`,
      'OPERATIONAL PLAN:',
      context.plan ?? '(none)',
      'RECON DIGEST:',
      context.recon?.digest ?? '(no recon — analyze from doctrine only, mark gaps [UNKNOWN])',
      weightLine(weights, 'analyst'),
      lessonsBlock(lessons),
    ]
      .filter(Boolean)
      .join('\n\n')
    const out = await chat(AGENT_MAP.analyst.system, user)
    await emitText(send, 'analyst', out)
    send({ t: 'ctx', key: 'analysis', value: out })
    send({ t: 'phase_done', phase: 'analysis', output: out })
  }

  // ── DEBATE — adversarial council (CoHI: advocate → forced cross-exam) ──
  async function debate(send: Send) {
    send({ t: 'phase', phase: 'debate', label: 'DEBATE' })
    const base = [
      `MISSION: ${objective}`,
      'OPERATIONAL PLAN:',
      context.plan ?? '(none)',
      'ANALYSIS:',
      context.analysis ?? '(none)',
      lessonsBlock(lessons),
    ]
      .filter(Boolean)
      .join('\n\n')

    const advocate = await chat(AGENT_MAP.strategist.system, `${base}\n\n${weightLine(weights, 'strategist')}`)
    await emitText(send, 'strategist', advocate)

    const skeptic = await chat(
      AGENT_MAP.skeptic.system,
      [`${base}\n\nSTRATEGIST POSITION — CROSS-EXAMINE IT:`, advocate, weightLine(weights, 'skeptic')].join('\n\n'),
    )
    await emitText(send, 'skeptic', skeptic)

    send({ t: 'ctx', key: 'debate', value: { advocate, skeptic } })
    send({ t: 'phase_done', phase: 'debate', output: `${advocate}\n\n---\n\n${skeptic}` })
  }

  // ── CONSENSUS — moderator scores, dissent preserved, never laundered ──
  async function consensus(send: Send) {
    send({ t: 'phase', phase: 'consensus', label: 'CONSENSUS' })
    const raw = await chat(
      AGENT_MAP.moderator.system,
      [
        `MISSION: ${objective}`,
        'ANALYSIS:',
        context.analysis ?? '(none)',
        'ADVOCATE (Strategist):',
        context.debate?.advocate ?? '(none)',
        'ADVERSARY (Skeptic):',
        context.debate?.skeptic ?? '(none)',
        weightLine(weights, 'moderator'),
      ].join('\n\n'),
    )
    const parsed = parseConsensus(raw)
    const clean = raw.replace(/```(?:json)?[\s\S]*?```/gi, '').trim()
    await emitText(send, 'moderator', clean || parsed.verdict)
    send({ t: 'ctx', key: 'consensus', value: parsed })
    send({ t: 'phase_done', phase: 'consensus', output: clean })
  }

  // ── SYNTHESIS — chief of staff assembles the final product ────────────
  async function synthesis(send: Send) {
    send({ t: 'phase', phase: 'synthesis', label: 'SYNTHESIS' })
    const dossier = [
      `MISSION: ${objective}`,
      context.plan ? `OPERATIONAL PLAN:\n${context.plan}` : '',
      context.recon ? `RECON DIGEST:\n${context.recon.digest}` : '',
      context.recon?.sources?.length
        ? `SOURCES:\n${context.recon.sources.map((s) => `- ${s.title} — ${s.host}`).join('\n')}`
        : '',
      context.analysis ? `ANALYSIS:\n${context.analysis}` : '',
      context.debate
        ? `ADVOCATE:\n${context.debate.advocate}\n\nADVERSARY:\n${context.debate.skeptic}`
        : '',
      context.consensus
        ? `COUNCIL VERDICT (score ${context.consensus.score}/100): ${context.consensus.verdict}${
            context.consensus.dissent ? `\nPRESERVED DISSENT: ${context.consensus.dissent}` : ''
          }`
        : '',
      lessonsBlock(lessons),
    ]
      .filter(Boolean)
      .join('\n\n---\n\n')
    const report = await chat(AGENT_MAP.synthesizer.system, dossier.slice(0, 24000))
    await emitText(send, 'synthesizer', report)
    send({ t: 'ctx', key: 'report', value: report })
    send({ t: 'phase_done', phase: 'synthesis', output: report })
  }

  // ── REVIEW — evolver closes the loop (a-evolve distillation, ATLAS grade)
  async function review(send: Send) {
    send({ t: 'phase', phase: 'review', label: 'EVOLUTION' })
    const outline = MODE_PHASES[mode]?.map((p) => PHASES[p].label).join(' → ') ?? 'n/a'
    const raw = await chat(
      AGENT_MAP.evolver.system,
      [
        `MISSION: ${objective}`,
        `PHASE OUTLINE: ${outline}`,
        context.consensus ? `CONSENSUS SCORE: ${context.consensus.score}/100` : '',
        'FINAL REPORT:',
        (context.report ?? '').slice(0, 6000),
      ]
        .filter(Boolean)
        .join('\n\n'),
    )
    const parsed = extractJson<{ grade?: number; lessons?: { text?: string; evidence?: string }[] }>(raw)
    const grade = Math.max(0, Math.min(100, Math.round(Number(parsed?.grade ?? 60)) || 0))
    const distilled = (parsed?.lessons ?? [])
      .filter((l): l is { text: string; evidence: string } => !!l && typeof l.text === 'string' && l.text.length > 4)
      .slice(0, 3)
      .map((l) => ({ text: l.text.slice(0, 180), evidence: (l.evidence ?? '').slice(0, 180) }))
    await emitBrief(
      send,
      'evolver',
      `after-action complete — grade ${grade}/100 — ${distilled.length} lesson(s) distilled → memory core`,
    )
    send({ t: 'ctx', key: 'review', value: { lessons: distilled, grade } })
    send({ t: 'phase_done', phase: 'review', output: raw })
  }

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send: Send = (e) => {
        if (dead) return
        try {
          controller.enqueue(encoder.encode(sseFrame(e)))
        } catch {
          dead = true
        }
      }
      try {
        await execute(send)
      } catch (err) {
        send({ t: 'error', message: err instanceof Error ? err.message : String(err) })
      } finally {
        dead = true
        try {
          controller.close()
        } catch {
          /* already closed */
        }
      }
    },
    cancel() {
      dead = true
    },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  })
}
