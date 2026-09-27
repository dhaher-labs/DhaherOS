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
  chatRouted,
  parseOrgan,
  FALLBACK_ZAI_CHANNEL,
  type Send,
} from '@/lib/server'
import type { PhasePayload, ReconSource } from '@/lib/types'

// ── BLACKHORNET NEXUS — Stateless Phase Executor v2 ─────────────────────
// ONE request = ONE phase. Browser owns the mission state machine (stlite
// law). LLM calls go through the OmniRoute-fusion channel router: z-ai
// core + operator BYOK channels, auto-failover on dead/limited routes.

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

  const channels =
    payload.channels && payload.channels.length > 0 ? payload.channels : [FALLBACK_ZAI_CHANNEL]

  const encoder = new TextEncoder()
  let dead = false

  async function routedChat(sys: string, user: string, send: Send): Promise<string> {
    const { text } = await chatRouted({
      channels,
      sys,
      user,
      onAttempt: (a) => {
        send({
          t: 'channel',
          id: a.id,
          label: a.label,
          status: a.status,
          detail: a.status === 'ok' ? `${a.kind} · ${a.ms}ms` : (a.error ?? 'route failed — failing over'),
        })
      },
    })
    return text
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
      case 'forge':
        await forge(send)
        break
      case 'evaluate':
        await evaluate(send)
        break
      default:
        throw new Error(`phase ${phase} executes client-side (sandbox is browser-native)`)
    }
  }

  // ── BRIEFING — commander decomposes the mission (deer-flow lead agent) ──
  async function briefing(send: Send) {
    send({ t: 'phase', phase: 'briefing', label: 'BRIEFING' })
    const user = [
      `MISSION: ${objective}`,
      `MODE: ${mode.toUpperCase()}`,
      weightLine(weights, 'commander'),
      lessonsBlock(lessons),
    ]
      .filter(Boolean)
      .join('\n\n')
    const plan = await routedChat(AGENT_MAP.commander.system, user, send)
    await emitText(send, 'commander', plan)
    send({ t: 'ctx', key: 'plan', value: plan })
    send({ t: 'phase_done', phase: 'briefing', output: plan })
  }

  // ── RECON — scout runs the self-healing intel chain (agent-reach pattern)
  async function recon(send: Send) {
    send({ t: 'phase', phase: 'recon', label: 'RECON' })

    // 1 — plan 3 search vectors
    send({ t: 'tool', agent: 'scout', tool: 'query_plan', label: 'query_plan · intel vectors', status: 'running' })
    const planQ = await routedChat(
      'You produce web search queries. Output ONLY a JSON array of exactly 3 short, precise, diverse search queries for the mission. No commentary, no markdown.',
      `Mission: ${objective}\nPlan excerpt: ${(context.plan ?? '').slice(0, 1200)}`,
      send,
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
        const res = await zaiSearch(q)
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
        const r = await zaiRead(s.url)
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

    const digest = await routedChat(
      AGENT_MAP.scout.system,
      [
        `MISSION: ${objective}`,
        weightLine(weights, 'scout'),
        lessonsBlock(lessons),
        intel || '(no intel channels returned data — report [UNKNOWN] gaps)',
      ].join('\n\n'),
      send,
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
    const out = await routedChat(AGENT_MAP.analyst.system, user, send)
    await emitText(send, 'analyst', out)
    send({ t: 'ctx', key: 'analysis', value: out })
    send({ t: 'phase_done', phase: 'analysis', output: out })
  }

  // ── DEBATE — adversarial council (CoHI: advocate → skeptic → CTO → CFO) ─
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

    const advocate = await routedChat(AGENT_MAP.strategist.system, `${base}\n\n${weightLine(weights, 'strategist')}`, send)
    await emitText(send, 'strategist', advocate)

    const skeptic = await routedChat(
      AGENT_MAP.skeptic.system,
      [`${base}\n\nSTRATEGIST POSITION — CROSS-EXAMINE IT:`, advocate, weightLine(weights, 'skeptic')].join('\n\n'),
      send,
    )
    await emitText(send, 'skeptic', skeptic)

    let cto: string | undefined
    let cfo: string | undefined
    if (mode === 'council') {
      cto = await routedChat(
        AGENT_MAP.cto.system,
        [`${base}\n\nADVOCATE:`, advocate, `\nADVERSARY:`, skeptic, weightLine(weights, 'cto')].join('\n\n'),
        send,
      )
      await emitText(send, 'cto', cto)
      cfo = await routedChat(
        AGENT_MAP.cfo.system,
        [`${base}\n\nADVOCATE:`, advocate, `\nADVERSARY:`, skeptic, `\nCTO NOTE:`, cto, weightLine(weights, 'cfo')].join('\n\n'),
        send,
      )
      await emitText(send, 'cfo', cfo)
    }

    send({ t: 'ctx', key: 'debate', value: { advocate, skeptic, cto, cfo } })
    send({ t: 'phase_done', phase: 'debate', output: [advocate, skeptic, cto, cfo].filter(Boolean).join('\n\n---\n\n') })
  }

  // ── CONSENSUS — moderator scores, dissent preserved, never laundered ──
  async function consensus(send: Send) {
    send({ t: 'phase', phase: 'consensus', label: 'CONSENSUS' })
    const raw = await routedChat(
      AGENT_MAP.moderator.system,
      [
        `MISSION: ${objective}`,
        'ANALYSIS:',
        context.analysis ?? '(none)',
        'ADVOCATE (Strategist):',
        context.debate?.advocate ?? '(none)',
        'ADVERSARY (Skeptic):',
        context.debate?.skeptic ?? '(none)',
        context.debate?.cto ? 'CTO SEAT:' + context.debate.cto : '',
        context.debate?.cfo ? 'CFO SEAT:' + context.debate.cfo : '',
        weightLine(weights, 'moderator'),
      ]
        .filter(Boolean)
        .join('\n\n'),
      send,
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
        ? `ADVOCATE:\n${context.debate.advocate}\n\nADVERSARY:\n${context.debate.skeptic}${
            context.debate.cto ? `\n\nCTO NOTE:\n${context.debate.cto}` : ''
          }${context.debate.cfo ? `\n\nCFO NOTE:\n${context.debate.cfo}` : ''}`
        : '',
      context.consensus
        ? `COUNCIL VERDICT (score ${context.consensus.score}/100): ${context.consensus.verdict}${
            context.consensus.dissent ? `\nPRESERVED DISSENT: ${context.consensus.dissent}` : ''
          }`
        : '',
      context.forge
        ? `FORGED ORGAN "${context.forge.name}":\nPURPOSE: ${context.forge.purpose}\nSANDBOX: ${
            context.sandbox?.ok ? 'PASSED' : `FAILED — ${context.sandbox?.error ?? 'unknown'}`
          } (logs: ${(context.sandbox?.logs ?? []).slice(0, 5).join(' | ') || 'none'})\nEVALUATION: grade ${
            context.evaluate?.grade ?? 'n/a'
          }/100 — ${context.evaluate?.verdict ?? ''}`
        : '',
      lessonsBlock(lessons),
    ]
      .filter(Boolean)
      .join('\n\n---\n\n')
    const report = await routedChat(AGENT_MAP.synthesizer.system, dossier.slice(0, 24000), send)
    await emitText(send, 'synthesizer', report)
    send({ t: 'ctx', key: 'report', value: report })
    send({ t: 'phase_done', phase: 'synthesis', output: report })
  }

  // ── REVIEW — evolver closes the loop (a-evolve distillation, ATLAS grade)
  async function review(send: Send) {
    send({ t: 'phase', phase: 'review', label: 'EVOLUTION' })
    const outline = MODE_PHASES[mode]?.map((p) => PHASES[p].label).join(' → ') ?? 'n/a'
    const raw = await routedChat(
      AGENT_MAP.evolver.system,
      [
        `MISSION: ${objective}`,
        `PHASE OUTLINE: ${outline}`,
        context.consensus ? `CONSENSUS SCORE: ${context.consensus.score}/100` : '',
        context.evaluate ? `SANDBOX EVALUATION: grade ${context.evaluate.grade}/100` : '',
        'FINAL REPORT:',
        (context.report ?? '').slice(0, 6000),
      ]
        .filter(Boolean)
        .join('\n\n'),
      send,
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

  // ── FORGE — architect writes the self-code organ (mue-x doctrine) ──────
  async function forge(send: Send) {
    send({ t: 'phase', phase: 'forge', label: 'FORGE' })
    const fixHint = context.evaluate?.retry ? `\nPREVIOUS ATTEMPT FAILED SANDBOX/REVIEW — FIX IT. Fix hint: ${context.evaluate.fixHint ?? 'see evaluation'}` : ''
    const raw = await routedChat(
      AGENT_MAP.architect.system,
      [
        `MISSION: ${objective}`,
        'OPERATIONAL PLAN:',
        context.plan ?? '(none)',
        weightLine(weights, 'architect'),
        lessonsBlock(lessons),
        fixHint,
      ]
        .filter(Boolean)
        .join('\n\n'),
      send,
    )
    const organ = parseOrgan(raw)
    if (!organ.code) {
      throw new Error('ARCHITECT produced no parsable ```js block — sandbox aborted')
    }
    send({
      t: 'tool',
      agent: 'architect',
      tool: 'organ_forged',
      label: `organ_forged · ${organ.name}`,
      status: 'ok',
      detail: `${organ.code.length} chars — ${organ.purpose.slice(0, 90)}`,
    })
    await emitBrief(send, 'architect', `organ "${organ.name}" forged — ${organ.code.length} chars — deploying to sandbox`)
    send({ t: 'ctx', key: 'forge', value: organ })
    send({ t: 'phase_done', phase: 'forge', output: raw })
  }

  // ── EVALUATE — review board grades the sandbox evidence ────────────────
  async function evaluate(send: Send) {
    send({ t: 'phase', phase: 'evaluate', label: 'EVALUATE' })
    const EVAL_SYSTEM = `You are the review board of the BlackHornet Nexus self-build loop. You receive a forged JS organ and its SANDBOX EVIDENCE (console logs, return value or error). Judge honestly: correctness, usefulness for the mission, robustness. If the organ crashed, produced trivial output, or does not serve the mission, grade below 60 and set retry=true with a concrete fixHint. Output ONLY this JSON:
\`\`\`json
{"grade": <0-100>, "verdict": "<one or two sentences>", "retry": <true|false>, "fixHint": "<only when retry: concrete fix instruction>"}
\`\`\``
    const raw = await routedChat(
      EVAL_SYSTEM,
      [
        `MISSION: ${objective}`,
        `ORGAN: ${context.forge?.name ?? 'n/a'} — ${context.forge?.purpose ?? ''}`,
        'CODE:',
        '```js',
        (context.forge?.code ?? '').slice(0, 4000),
        '```',
        'SANDBOX EVIDENCE:',
        context.sandbox?.ok
          ? `PASSED in ${context.sandbox.ms}ms\nLOGS:\n${(context.sandbox.logs ?? []).join('\n').slice(0, 1500)}\nRETURN: ${context.sandbox.result?.slice(0, 800)}`
          : `FAILED: ${context.sandbox?.error ?? 'unknown'}\nLOGS:\n${(context.sandbox?.logs ?? []).join('\n').slice(0, 1500)}`,
        `EXPECTATION: ${context.forge?.expect ?? ''}`,
      ].join('\n'),
      send,
    )
    const parsed = extractJson<{ grade?: number; verdict?: string; retry?: boolean; fixHint?: string }>(raw)
    const out = {
      grade: Math.max(0, Math.min(100, Math.round(Number(parsed?.grade ?? (context.sandbox?.ok ? 60 : 20))) || 0)),
      verdict: (parsed?.verdict ?? 'evaluated').slice(0, 300),
      retry: !!parsed?.retry,
      fixHint: (parsed?.fixHint ?? '').slice(0, 250),
    }
    await emitBrief(
      send,
      'evolver',
      `organ graded ${out.grade}/100 — ${out.verdict}${out.retry ? ' — RETRY ordered with fix hint' : ' — accepted'}`,
    )
    send({ t: 'ctx', key: 'evaluate', value: out })
    send({ t: 'phase_done', phase: 'evaluate', output: raw })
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

// z-ai native tool channels (web_search / page_reader are z-ai functions)
import ZAI from 'z-ai-web-dev-sdk'
let zaiCache: Awaited<ReturnType<typeof ZAI.create>> | null = null
async function getZai() {
  if (!zaiCache) zaiCache = await ZAI.create()
  return zaiCache
}
async function zaiSearch(q: string) {
  const zai = await getZai()
  return zai.functions.invoke('web_search', { query: q, num: 5 })
}
async function zaiRead(url: string) {
  const zai = await getZai()
  return zai.functions.invoke('page_reader', { url })
}
