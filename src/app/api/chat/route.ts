import ZAI from 'z-ai-web-dev-sdk'
import { AGENT_MAP } from '@/lib/agents'
import { emitText, weightLine, lessonsBlock, sseFrame, type Send } from '@/lib/server'
import type { AgentId, ChatMsg } from '@/lib/types'

// ── BLACKHORNET NEXUS — Direct Uplink ───────────────────────────────────
// One agent, one stateless request. Persona + Darwinian weight + lessons
// are injected server-side; the browser keeps the conversation.

export const runtime = 'nodejs'
export const maxDuration = 60
export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  let body: { agentId?: AgentId; messages?: ChatMsg[]; lessons?: string[]; weights?: Record<AgentId, number> }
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

  let zai: Awaited<ReturnType<typeof ZAI.create>>
  try {
    zai = await ZAI.create()
  } catch (err) {
    return Response.json(
      { error: `core offline: ${err instanceof Error ? err.message : String(err)}` },
      { status: 503 },
    )
  }

  try {
    const completion = await zai.chat.completions.create({
      messages: [
        { role: 'assistant', content: sys },
        ...body.messages.slice(-12).map((m) => ({ role: m.role, content: m.content })),
      ],
      thinking: { type: 'disabled' },
    })
    const text = completion.choices[0]?.message?.content ?? ''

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
