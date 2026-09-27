import { AGENT_MAP } from '@/lib/agents'
import { emitText, weightLine, lessonsBlock, sseFrame, chatRouted, FALLBACK_ZAI_CHANNEL, type Send } from '@/lib/server'
import type { AgentId, ChatMsg } from '@/lib/types'

// ── BLACKHORNET NEXUS — Direct Uplink ───────────────────────────────────
// One agent, one stateless request. Persona + Darwinian weight + lessons
// injected server-side; LLM routed across channels (OmniRoute fusion).

export const runtime = 'nodejs'
export const maxDuration = 60
export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  let body: { agentId?: AgentId; messages?: ChatMsg[]; lessons?: string[]; weights?: Record<AgentId, number>; channels?: import('@/lib/types').LLMChannel[] }
  try {
    body = await req.json()
  } catch {
    return Response.json({ error: 'bad payload' }, { status: 400 })
  }

  const agentId = body.agentId
  const agent = agentId ? AGENT_MAP[agentId] : undefined
  if (!agent || !Array.isArray(body.messages) || body.messages.length === 0) {
    return Response.json({ error: 'invalid agent or empty messages' }, { status: 400 })
  }

  const sys = [
    agent.system,
    weightLine(body.weights, agent.id),
    lessonsBlock(body.lessons),
    'You are now in DIRECT UPLINK mode — conversing with the operator. Stay in persona, be concise.',
  ].join('\n\n')

  try {
    // multi-turn fidelity: flatten history into one routed prompt
    const history = body.messages
      .slice(-12)
      .map((m) => `${m.role === 'user' ? 'OPERATOR' : 'YOU'}: ${m.content}`)
      .join('\n\n')
    const routed = await chatRouted({
      channels: body.channels && body.channels.length > 0 ? body.channels : [FALLBACK_ZAI_CHANNEL],
      sys,
      user: history,
    })
    const text = routed.text

    const encoder = new TextEncoder()
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        const send: Send = (e) => {
          try {
            controller.enqueue(encoder.encode(sseFrame(e)))
          } catch {
            /* closed */
          }
        }
        await emitText(send, agent.id, text, 64, 8)
        try {
          controller.close()
        } catch {
          /* already closed */
        }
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
  } catch (err) {
    return Response.json(
      { error: `uplink failed: ${err instanceof Error ? err.message : String(err)}` },
      { status: 500 },
    )
  }
}
