import { NextRequest, NextResponse } from 'next/server'

// ── DhaherOS — health probe ──────────────────────────────────────────────
// Without XTransformPort: returns the static Next.js pulse (legacy contract).
// With XTransformPort=PORT: proxies to http://127.0.0.1:PORT/api/health so the
// UI badge reflects the actual control-plane (:3031) status.

export const dynamic = 'force-dynamic'

function allowedPort(port: number): boolean {
  return Number.isInteger(port) && port >= 3000 && port <= 3999
}

export async function GET(req: NextRequest) {
  const url = new URL(req.url)
  const portStr = url.searchParams.get('XTransformPort')
  if (!portStr) {
    return NextResponse.json({
      ok: true,
      service: 'blackhornet-nexus-core',
      version: '1.0.0',
      deployment: 'stateless-serverless',
      time: new Date().toISOString(),
    })
  }
  const port = Number(portStr)
  if (!allowedPort(port)) {
    return NextResponse.json({ ok: false, error: 'bad_port', port: portStr }, { status: 400 })
  }
  try {
    const upstream = new URL('/api/health', `http://127.0.0.1:${port}/`)
    const r = await fetch(upstream.toString(), { cache: 'no-store', headers: { accept: 'application/json' } })
    const text = await r.text()
    const headers = new Headers()
    headers.set('content-type', r.headers.get('content-type') || 'application/json')
    return new NextResponse(text, { status: r.status, headers })
  } catch (e: any) {
    return NextResponse.json(
      { ok: false, error: 'upstream_unreachable', port, detail: String(e?.message || e) },
      { status: 502 },
    )
  }
}
