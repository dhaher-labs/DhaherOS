import { NextRequest, NextResponse } from 'next/server'
import ZAI from 'z-ai-web-dev-sdk'

/**
 * OpenAI-compatible bridge backed by GLM (z-ai-web-dev-sdk).
 * Used by the self-hosted Yao Agents hub (mini-service, port 5099) as its
 * model provider. Bearer-token protected (YAO_BRIDGE_TOKEN).
 */

export const dynamic = 'force-dynamic'
export const maxDuration = 120

let zaiPromise: Promise<InstanceType<typeof ZAI>> | null = null

function getZAI() {
  if (!zaiPromise) zaiPromise = ZAI.create()
  return zaiPromise
}

function errorResponse(message: string, status: number, type = 'invalid_request_error') {
  return NextResponse.json({ error: { message, type, code: status } }, { status })
}

interface OpenAIMessage {
  role: string
  content: unknown
}

export async function POST(req: NextRequest) {
  const token = process.env.YAO_BRIDGE_TOKEN ?? ''
  if (!token) return errorResponse('Bridge not configured', 503, 'api_error')

  const auth = req.headers.get('authorization') ?? ''
  if (auth !== `Bearer ${token}`) return errorResponse('Invalid or missing bearer token', 401)

  let body: { model?: string; messages?: OpenAIMessage[]; stream?: boolean }
  try {
    body = await req.json()
  } catch {
    return errorResponse('Invalid JSON body', 400)
  }

  const messages = Array.isArray(body?.messages) ? body.messages : null
  if (!messages || messages.length === 0) return errorResponse('messages array is required', 400)

  // Map OpenAI roles onto the GLM SDK contract:
  // system -> assistant (per SDK convention), tool -> user, keep user/assistant.
  const mapped = messages
    .slice(-24)
    .map((m) => ({
      role:
        m.role === 'system' ? 'assistant' : m.role === 'tool' ? 'user' : m.role,
      content:
        typeof m.content === 'string' ? m.content : JSON.stringify(m.content ?? ''),
    }))
    .filter((m) => m.role === 'user' || m.role === 'assistant')

  const model = body.model ?? 'glm-4.6'
  const id = `chatcmpl-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`
  const created = Math.floor(Date.now() / 1000)

  try {
    const zai = await getZAI()
    const completion = await zai.chat.completions.create({
      messages: mapped,
      thinking: { type: 'disabled' },
    })
    const content = completion.choices?.[0]?.message?.content ?? ''

    if (body.stream !== true) {
      return NextResponse.json({
        id,
        object: 'chat.completion',
        created,
        model,
        choices: [
          { index: 0, message: { role: 'assistant', content }, finish_reason: 'stop' },
        ],
        usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
      })
    }

    // Simulated SSE streaming (chunk the completed answer).
    const encoder = new TextEncoder()
    const parts = content.match(/[\s\S]{1,120}/g) ?? []
    const sse = new ReadableStream({
      start(controller) {
        for (const part of parts) {
          const evt = {
            id,
            object: 'chat.completion.chunk',
            created,
            model,
            choices: [{ index: 0, delta: { content: part }, finish_reason: null }],
          }
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(evt)}\n\n`))
        }
        const done = {
          id,
          object: 'chat.completion.chunk',
          created,
          model,
          choices: [{ index: 0, delta: {}, finish_reason: 'stop' }],
        }
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(done)}\n\n`))
        controller.enqueue(encoder.encode('data: [DONE]\n\n'))
        controller.close()
      },
    })
    return new Response(sse, {
      headers: {
        'content-type': 'text/event-stream; charset=utf-8',
        'cache-control': 'no-cache, no-transform',
        connection: 'keep-alive',
        'x-accel-buffering': 'no',
      },
    })
  } catch (e) {
    const message = e instanceof Error ? e.message : 'upstream model error'
    return errorResponse(message, 502, 'api_error')
  }
}
