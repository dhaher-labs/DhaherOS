import ZAI from 'z-ai-web-dev-sdk'
import { asRecord, str } from '@/lib/server'

// ── BLACKHORNET NEXUS — Recon Tool (standalone) ─────────────────────────
// agent-reach pattern: single capability endpoint the operator can hit
// directly from the UI. Stateless, zero-fee.

export const runtime = 'nodejs'
export const maxDuration = 60
export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  let body: { query?: string; num?: number }
  try {
    body = await req.json()
  } catch {
    return Response.json({ error: 'bad payload' }, { status: 400 })
  }

  const query = (body.query ?? '').trim()
  if (!query) return Response.json({ error: 'query required' }, { status: 400 })

  try {
    const zai = await ZAI.create()
    const res = await zai.functions.invoke('web_search', {
      query,
      num: Math.min(Math.max(Number(body.num) || 6, 1), 10),
    })
    const results = (Array.isArray(res) ? res : []).map((r) => {
      const rec = asRecord(r) ?? {}
      return {
        name: str(rec.name),
        url: str(rec.url),
        snippet: str(rec.snippet),
        host: str(rec.host_name),
        date: str(rec.date),
      }
    })
    return Response.json({ ok: true, query, results })
  } catch (err) {
    return Response.json(
      { ok: false, error: `recon channel down: ${err instanceof Error ? err.message : String(err)}` },
      { status: 500 },
    )
  }
}
