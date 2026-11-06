// ── DHAHER-OS P1 — CONTROL PLANE SERVER (registry-bound) ─────────────────
// Server-side helpers that touch the 595-role registry. Never import this
// from client components — roles.json (292 KB) stays server-side.
// Client-safe state machine lives in ./control-plane-core.

import rolesData from '@/data/dhaheros/roles.json'
import type { RoleDef } from './registry-types'
import { deriveRisk } from './control-plane-core'

const ROLES = rolesData as RoleDef[]
const ROLE_BY_ID = new Map<number, RoleDef>(ROLES.map((r) => [r.id, r]))

export function findRole(roleKey: number): RoleDef | undefined {
  return ROLE_BY_ID.get(roleKey)
}

export interface DerivedTaskFields {
  roleName: string
  division: string
  domain: string
  scale: string
  tier: string
  seat: string
  risk: ReturnType<typeof deriveRisk>
}

/** All task classification fields derive from the registry — never the client. */
export function deriveTaskFields(role: RoleDef): DerivedTaskFields {
  return {
    roleName: role.name,
    division: role.division,
    domain: role.domain,
    scale: role.scale,
    tier: role.tier,
    seat: role.seat,
    risk: deriveRisk(role.tier),
  }
}
