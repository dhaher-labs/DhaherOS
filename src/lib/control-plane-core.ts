// ── DHAHER-OS P1 — CONTROL PLANE CORE (client-safe, no registry import) ──
// Task state machine + tier permission binding per DhaherOS_Plan.md v1.5
// (§9 RoleDefinition, §13 roadmap P1). No heavy server imports — safe for
// both API routes and client components.
//
// Plan §13 P1 focus: "Model task, state machine, persistence, event/audit
// log, cancellation, timeout, retry, recovery."
// Gate evidence mapping:
//   success       → RUNNING → DONE (complete)
//   crash-restart → RUNNING lease expiry → TIMEOUT (lazy sweep on any read)
//                   + SQLite persistence survives process restarts
//   timeout       → leaseUntil expired → TIMEOUT
//   retry         → FAILED/TIMEOUT → QUEUED (attempts ≤ 1 + maxRetries)
//   denial        → tier gate (read_only tier + externalEffect → 422),
//                   approval deny → DENIED, seat mismatch → ACCESS_DENIED
//
// DL-13 (approval matrix) diisi DEFAULT konservatif atas mandat "terserah"
// pemilik 2026-11-06 — reversible, tercatat di PIVOT_RECORD.md DL-38.

import type { RegistryTier } from './registry-types'

// ── statuses ───────────────────────────────────────────────────────────────

export const TASK_STATUSES = [
  'QUEUED',
  'WAITING_APPROVAL',
  'RUNNING',
  'DONE',
  'FAILED',
  'TIMEOUT',
  'CANCELLED',
  'DENIED',
] as const

export type TaskStatus = (typeof TASK_STATUSES)[number]

export const TERMINAL_STATUSES: readonly TaskStatus[] = ['DONE', 'CANCELLED', 'DENIED']

/** FAILED & TIMEOUT are retryable states; DONE/CANCELLED/DENIED are final. */
export function isRetryable(s: string): boolean {
  return s === 'FAILED' || s === 'TIMEOUT'
}

// ── transitions (state machine core) ───────────────────────────────────────

const TRANSITIONS: Record<TaskStatus, readonly TaskStatus[]> = {
  QUEUED: ['WAITING_APPROVAL', 'RUNNING', 'CANCELLED', 'DENIED'],
  WAITING_APPROVAL: ['RUNNING', 'CANCELLED', 'DENIED'],
  RUNNING: ['DONE', 'FAILED', 'TIMEOUT', 'CANCELLED'],
  DONE: [],
  FAILED: ['QUEUED'],
  TIMEOUT: ['QUEUED'],
  CANCELLED: [],
  DENIED: [],
}

export function canTransition(from: string, to: string): boolean {
  const allowed = TRANSITIONS[from as TaskStatus]
  return allowed !== undefined && allowed.includes(to as TaskStatus)
}

/** Allowed target states from `from` (for error messages & UI hints). */
export function allowedTargets(from: string): readonly TaskStatus[] {
  return TRANSITIONS[from as TaskStatus] ?? []
}

// ── actors ─────────────────────────────────────────────────────────────────

export type Actor = `seat:${string}` | 'human-owner' | 'system'

export function seatActor(seat: string): Actor {
  return `seat:${seat}`
}

/** Only the bound seat (or the human-owner override) may act on a task. */
export function isActorAuthorized(actor: string, seat: string): boolean {
  return actor === 'human-owner' || actor === seatActor(seat)
}

/** Approval/denial of gated tasks is a human-owner right (DL-13 default). */
export function isApprovalActor(actor: string): boolean {
  return actor === 'human-owner'
}

// ── tier → risk binding (registry policy, Plan §9) ─────────────────────────

export type TaskRisk = 'read_only' | 'local' | 'gated'

/**
 * DL-13 default matrix (conservative):
 *   agent / officer  → read_only : compute & draft only, never external
 *   senior           → local     : local workspace execution authorized
 *   lead / executive → gated     : every run passes the human approval gate
 */
export function deriveRisk(tier: string): TaskRisk {
  switch (tier as RegistryTier) {
    case 'agent':
    case 'officer':
      return 'read_only'
    case 'senior':
      return 'local'
    default:
      return 'gated'
  }
}

/** read_only tiers may not request external effects at all (Plan §9 permission). */
export function canRequestExternalEffect(tier: string): boolean {
  return deriveRisk(tier) !== 'read_only'
}

// ── allowed timeout buckets (seconds) ──────────────────────────────────────

export const TIMEOUT_OPTIONS = [5, 60, 300, 900, 1800] as const
export const MAX_RETRIES_LIMIT = 3

/** total allowed runs = 1 initial + maxRetries */
export function totalAllowedRuns(maxRetries: number): number {
  return 1 + maxRetries
}

// ── lease / timeout helpers ────────────────────────────────────────────────

export function leaseDeadline(timeoutSec: number): Date {
  return new Date(Date.now() + timeoutSec * 1000)
}

export function leaseExpired(leaseUntil: Date | string | number | null | undefined): boolean {
  if (leaseUntil === null || leaseUntil === undefined || leaseUntil === '') return false
  const t = leaseUntil instanceof Date ? leaseUntil.getTime() : new Date(leaseUntil).getTime()
  return !Number.isNaN(t) && t <= Date.now()
}

// ── DTO shapes (shared by routes + UI) ─────────────────────────────────────

export interface CreateTaskBody {
  roleKey: number
  title: string
  objective?: string
  externalEffect?: boolean
  maxRetries?: number
  timeoutSec?: number
  payload?: Record<string, unknown>
}

export interface TaskEventDto {
  id: string
  type: string
  actor: string
  fromStatus: string | null
  toStatus: string | null
  message: string
  data: Record<string, unknown>
  createdAt: string
}

export interface TaskDto {
  id: string
  title: string
  objective: string
  roleKey: number
  roleName: string
  division: string
  domain: string
  scale: string
  tier: string
  seat: string
  status: TaskStatus
  risk: TaskRisk
  externalEffect: boolean
  requiresApproval: boolean
  attempts: number
  maxRetries: number
  timeoutSec: number
  leaseUntil: string | null
  leaseExpired: boolean
  payload: Record<string, unknown>
  result: Record<string, unknown> | null
  failureReason: string | null
  approvedBy: string | null
  createdBy: string
  createdAt: string
  updatedAt: string
}

export interface TasksListResponse {
  ok: true
  total: number
  tasks: TaskDto[]
  stats: Record<TaskStatus | 'ALL', number>
  swept: number
}

export interface TaskDetailResponse {
  ok: true
  task: TaskDto
  events: TaskEventDto[]
}

export interface ActionBody {
  action: 'run' | 'approve' | 'deny' | 'complete' | 'fail' | 'cancel' | 'retry'
  actor: string
  result?: Record<string, unknown>
  reason?: string
}

export interface TaskActionResponse {
  ok: true
  task: TaskDto
  event: TaskEventDto
}

export interface TaskErrorResponse {
  ok: false
  error: string
  code:
    | 'VALIDATION'
    | 'NOT_FOUND'
    | 'TIER_VIOLATION'
    | 'BAD_TRANSITION'
    | 'ACCESS_DENIED'
    | 'MAX_ATTEMPTS'
    | 'INTERNAL'
  detail?: string
}

// ── status / risk chip palette (UI mapping) ────────────────────────────────

export const STATUS_STYLE: Record<TaskStatus, string> = {
  QUEUED: 'border-zinc-700 bg-zinc-800/60 text-zinc-300',
  WAITING_APPROVAL: 'border-amber-400/40 bg-amber-400/10 text-amber-300',
  RUNNING: 'border-lime-400/40 bg-lime-400/10 text-lime-300',
  DONE: 'border-emerald-400/40 bg-emerald-400/10 text-emerald-300',
  FAILED: 'border-rose-400/40 bg-rose-400/10 text-rose-300',
  TIMEOUT: 'border-orange-400/40 bg-orange-400/10 text-orange-300',
  CANCELLED: 'border-zinc-700 bg-zinc-900 text-zinc-500',
  DENIED: 'border-red-500/40 bg-red-500/10 text-red-300',
}

export const RISK_STYLE: Record<TaskRisk, string> = {
  read_only: 'text-violet-400',
  local: 'text-teal-300',
  gated: 'text-amber-400',
}
