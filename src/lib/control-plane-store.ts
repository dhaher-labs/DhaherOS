// ── DHAHER-OS P1 — CONTROL PLANE STORE (server) ──────────────────────────
// Prisma persistence + DTO mapping + lease sweep (lazy timeout recovery) +
// audit event writer. Imported only by API routes — never by client code.

import { db } from '@/lib/db'
import type { ControlTask, TaskEvent } from '@prisma/client'
import {
  TASK_STATUSES,
  leaseExpired,
  type TaskDto,
  type TaskEventDto,
  type TaskStatus,
} from './control-plane-core'

// ── DTO mapping ────────────────────────────────────────────────────────────

/** SQLite driver may hand back Date OR string — coerce safely. */
function toIso(v: Date | string | number | null | undefined): string | null {
  if (v === null || v === undefined || v === '') return null
  const d = v instanceof Date ? v : new Date(v)
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

function safeParseJson(raw: string | null | undefined, fallback: unknown): unknown {
  if (raw === null || raw === undefined || raw === '') return fallback
  try {
    return JSON.parse(raw)
  } catch {
    return fallback
  }
}

export function toEventDto(e: TaskEvent): TaskEventDto {
  return {
    id: e.id,
    type: e.type,
    actor: e.actor,
    fromStatus: e.fromStatus,
    toStatus: e.toStatus,
    message: e.message,
    data: safeParseJson(e.data, {}) as Record<string, unknown>,
    createdAt: toIso(e.createdAt) ?? new Date(0).toISOString(),
  }
}

export function toTaskDto(t: ControlTask): TaskDto {
  return {
    id: t.id,
    title: t.title,
    objective: t.objective,
    roleKey: t.roleKey,
    roleName: t.roleName,
    division: t.division,
    domain: t.domain,
    scale: t.scale,
    tier: t.tier,
    seat: t.seat,
    status: t.status as TaskStatus,
    risk: t.risk as TaskDto['risk'],
    externalEffect: t.externalEffect,
    requiresApproval: t.requiresApproval,
    attempts: t.attempts,
    maxRetries: t.maxRetries,
    timeoutSec: t.timeoutSec,
    leaseUntil: toIso(t.leaseUntil),
    leaseExpired: leaseExpired(t.leaseUntil),
    payload: safeParseJson(t.payload, {}) as Record<string, unknown>,
    result: safeParseJson(t.result, null) as Record<string, unknown> | null,
    failureReason: t.failureReason,
    approvedBy: t.approvedBy,
    createdBy: t.createdBy,
    createdAt: toIso(t.createdAt) ?? new Date(0).toISOString(),
    updatedAt: toIso(t.updatedAt) ?? new Date(0).toISOString(),
  }
}

// ── audit event writer ─────────────────────────────────────────────────────

export interface AuditEventInput {
  taskId: string
  type: string
  actor: string
  fromStatus?: string | null
  toStatus?: string | null
  message?: string
  data?: Record<string, unknown>
}

export async function logEvent(input: AuditEventInput): Promise<TaskEventDto> {
  const e = await db.taskEvent.create({
    data: {
      taskId: input.taskId,
      type: input.type,
      actor: input.actor,
      fromStatus: input.fromStatus ?? null,
      toStatus: input.toStatus ?? null,
      message: input.message ?? '',
      data: JSON.stringify(input.data ?? {}),
    },
  })
  return toEventDto(e)
}

// ── lease sweep (lazy timeout / crash recovery — no cron needed) ───────────
// Any RUNNING task whose lease expired is demoted to TIMEOUT with an audit
// event. Runs opportunistically on every list/detail/action read, so no
// scheduler exists and none is allowed (anti-abuse: no new cron).

export async function sweepExpiredLeases(): Promise<{ swept: number }> {
  const expired = await db.controlTask.findMany({
    where: { status: 'RUNNING', leaseUntil: { lte: new Date() } },
    select: { id: true, timeoutSec: true, attempts: true },
  })
  for (const t of expired) {
    await db.controlTask.update({
      where: { id: t.id },
      data: { status: 'TIMEOUT', leaseUntil: null },
    })
    await logEvent({
      taskId: t.id,
      type: 'TIMEOUT',
      actor: 'system',
      fromStatus: 'RUNNING',
      toStatus: 'TIMEOUT',
      message: `lease expired after ${t.timeoutSec}s (attempt ${t.attempts}) — crash/timeout recovery`,
      data: { timeoutSec: t.timeoutSec, attempts: t.attempts },
    })
  }
  return { swept: expired.length }
}

// ── stats ──────────────────────────────────────────────────────────────────

export async function computeStats(): Promise<Record<TaskStatus | 'ALL', number>> {
  const grouped = await db.controlTask.groupBy({ by: ['status'], _count: { _all: true } })
  const counts = new Map(grouped.map((g) => [g.status, g._count._all]))
  const stats = {} as Record<TaskStatus | 'ALL', number>
  let all = 0
  for (const s of TASK_STATUSES) {
    const n = counts.get(s) ?? 0
    stats[s] = n
    all += n
  }
  stats.ALL = all
  return stats
}
