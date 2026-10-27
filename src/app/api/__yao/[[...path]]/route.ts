import { NextRequest } from 'next/server'
import { proxyToYao } from '@/lib/yao-proxy'

/**
 * Yao Agents internal admin API — the dashboard SPA calls /api/__yao/*.
 * Only the __yao namespace is captured; other /api/* routes stay Next-owned.
 */

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ path?: string[] }> }

export async function GET(req: NextRequest, ctx: Ctx) {
  const { path } = await ctx.params
  return proxyToYao(req, '/api/__yao', path)
}
export async function POST(req: NextRequest, ctx: Ctx) {
  const { path } = await ctx.params
  return proxyToYao(req, '/api/__yao', path)
}
export async function PUT(req: NextRequest, ctx: Ctx) {
  const { path } = await ctx.params
  return proxyToYao(req, '/api/__yao', path)
}
export async function PATCH(req: NextRequest, ctx: Ctx) {
  const { path } = await ctx.params
  return proxyToYao(req, '/api/__yao', path)
}
export async function DELETE(req: NextRequest, ctx: Ctx) {
  const { path } = await ctx.params
  return proxyToYao(req, '/api/__yao', path)
}
export async function OPTIONS(req: NextRequest, ctx: Ctx) {
  const { path } = await ctx.params
  return proxyToYao(req, '/api/__yao', path)
}
