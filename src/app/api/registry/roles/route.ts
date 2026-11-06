import { NextRequest, NextResponse } from 'next/server'
import rolesData from '@/data/dhaheros/roles.json'
import registryData from '@/data/dhaheros/registry.json'
import type { RoleDef, RegistryMeta, RolesApiResponse, RegistryTier } from '@/lib/registry-types'

export const dynamic = 'force-dynamic'

const ROLES = rolesData as RoleDef[]
const META = registryData as unknown as RegistryMeta

const TIER_VALUES = new Set(['executive', 'lead', 'senior', 'officer', 'agent'])

/**
 * GET /api/registry/roles
 * Query params:
 *   q        — free-text search (name, division, domain, capabilities)
 *   division — division name (exact) or division number
 *   domain   — DhaherOS architecture domain (exact)
 *   tier     — executive | lead | senior | officer | agent
 *   scale    — personal | project | institution
 *   limit    — page size (default 80, max 200)
 *   offset   — page offset
 */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams
  const q = (sp.get('q') ?? '').trim().toLowerCase()
  const division = (sp.get('division') ?? '').trim()
  const domain = (sp.get('domain') ?? '').trim()
  const tier = (sp.get('tier') ?? '').trim().toLowerCase()
  const scale = (sp.get('scale') ?? '').trim().toLowerCase()
  const limit = Math.min(Math.max(parseInt(sp.get('limit') ?? '80', 10) || 80, 1), 200)
  const offset = Math.max(parseInt(sp.get('offset') ?? '0', 10) || 0, 0)

  let list = ROLES

  if (q) {
    list = list.filter((r) =>
      r.name.toLowerCase().includes(q) ||
      r.division.toLowerCase().includes(q) ||
      (r.subgroup ?? '').toLowerCase().includes(q) ||
      r.domain.toLowerCase().includes(q) ||
      r.capabilities.some((c) => c.includes(q)),
    )
  }
  if (division) {
    const asNum = parseInt(division, 10)
    if (!Number.isNaN(asNum) && String(asNum) === division) {
      list = list.filter((r) => r.divisionNo === asNum)
    } else {
      const d = division.toLowerCase()
      list = list.filter((r) => r.division.toLowerCase() === d)
    }
  }
  if (domain) {
    const dm = domain.toLowerCase()
    list = list.filter((r) => r.domain.toLowerCase() === dm)
  }
  if (tier && TIER_VALUES.has(tier)) {
    list = list.filter((r) => r.tier === (tier as RegistryTier))
  }
  if (scale && ['personal', 'project', 'institution'].includes(scale)) {
    list = list.filter((r) => r.scale === scale)
  }

  const filtered = list.length
  const roles = list.slice(offset, offset + limit)

  const body: RolesApiResponse = {
    ok: true,
    total: ROLES.length,
    filtered,
    roles,
    meta: {
      generated: META.generated,
      divisions: META.divisions.map((d) => ({ no: d.no, name: d.name, count: d.count })),
      domains: META.domains,
      tiers: META.tiers.map((t) => ({ tier: t.tier, count: t.count })),
    },
  }

  return NextResponse.json(body, {
    headers: { 'Cache-Control': 'no-store' },
  })
}
