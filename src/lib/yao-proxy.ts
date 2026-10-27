import { NextRequest } from 'next/server'
import { ensureYaoHub } from '@/lib/yao-hub-manager'

/**
 * Transparent reverse-proxy to the self-hosted Yao Agents hub (engine on port 5099).
 * Lets the main app embed/proxy the hub's dashboard (/dashboard/*) and
 * OpenAPI (/v1/*) through the single exposed origin.
 */

const YAO_BASE = process.env.YAO_HUB_URL ?? 'http://127.0.0.1:5099'

const HOP_BY_HOP = new Set([
  'host',
  'connection',
  'keep-alive',
  'transfer-encoding',
  'upgrade',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
])

export async function proxyToYao(req: NextRequest, prefix: string, path: string[] | undefined) {
  // Lazy-boot: guarantees the engine is running even if instrumentation missed.
  try {
    await ensureYaoHub()
  } catch {
    /* fall through — fetch below will surface the error */
  }

  const sub = (path ?? []).map((p) => encodeURIComponent(p)).join('/')
  const search = req.nextUrl.search ?? ''
  const target = `${YAO_BASE}${prefix}${sub ? `/${sub}` : ''}${search}`

  const headers = new Headers()
  req.headers.forEach((value, key) => {
    if (!HOP_BY_HOP.has(key.toLowerCase())) headers.set(key, value)
  })
  headers.set('accept-encoding', 'identity')

  const hasBody = !['GET', 'HEAD'].includes(req.method)
  const body = hasBody ? await req.arrayBuffer() : undefined

  try {
    const upstream = await fetch(target, {
      method: req.method,
      headers,
      body: hasBody ? body : undefined,
      redirect: 'manual',
      cache: 'no-store',
    })

    const outHeaders = new Headers()
    upstream.headers.forEach((value, key) => {
      const k = key.toLowerCase()
      if (HOP_BY_HOP.has(k) || k === 'content-encoding' || k === 'content-length') return
      outHeaders.append(key, value)
    })

    const location = upstream.headers.get('location')
    if (location) {
      try {
        const loc = new URL(location, YAO_BASE)
        outHeaders.set('location', `${loc.pathname}${loc.search}${loc.hash}`)
      } catch {
        outHeaders.set('location', location)
      }
    }

    const res = new Response(upstream.body, { status: upstream.status, headers: outHeaders })
    return res
  } catch (e) {
    const message = e instanceof Error ? e.message : 'yao hub unreachable'
    return new Response(
      JSON.stringify({ error: 'YAO_HUB_UNREACHABLE', message }),
      { status: 502, headers: { 'content-type': 'application/json' } }
    )
  }
}
