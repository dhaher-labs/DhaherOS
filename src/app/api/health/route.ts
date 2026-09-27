import { NextResponse } from 'next/server'

// ── BLACKHORNET NEXUS — Core Pulse ──────────────────────────────────────
// agent-reach "doctor" pattern: one health probe for the tool layer.
// Stateless → always true here; the browser uses it for the status pill.

export const dynamic = 'force-dynamic'

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: 'blackhornet-nexus-core',
    version: '1.0.0',
    deployment: 'stateless-serverless',
    time: new Date().toISOString(),
  })
}
