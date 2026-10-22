import { NextRequest } from 'next/server'
import { proxyToYao } from '@/lib/yao-proxy'

/** Reverse-proxies the Yao Agents OpenAPI (/v1/*) — SSE & REST passthrough. */

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ path?: string[] }> }

export async function GET(req: NextRequest, ctx: Ctx) {
  const { path } = await ctx.params
  return proxyToYao(req, '/v1', path)
}
export async function POST(req: NextRequest, ctx: Ctx) {
  const { path } = await ctx.params
  return proxyToYao(req, '/v1', path)
}
export async function PUT(req: NextRequest, ctx: Ctx) {
  const { path } = await ctx.params
  return proxyToYao(req, '/v1', path)
}
export async function PATCH(req: NextRequest, ctx: Ctx) {
  const { path } = await ctx.params
  return proxyToYao(req, '/v1', path)
}
export async function DELETE(req: NextRequest, ctx: Ctx) {
  const { path } = await ctx.params
  return proxyToYao(req, '/v1', path)
}
export async function OPTIONS(req: NextRequest, ctx: Ctx) {
  const { path } = await ctx.params
  return proxyToYao(req, '/v1', path)
}
