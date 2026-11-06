// ── DHAHER-OS P1 — /api/control/tasks/[id]/actions ───────────────────────
// POST : state-machine transitions with tier/seat/approval enforcement.
//   run      QUEUED → (WAITING_APPROVAL | RUNNING)   seat owner only
//   approve  WAITING_APPROVAL → RUNNING              human-owner only
//   deny     WAITING_APPROVAL → DENIED                human-owner only
//   complete RUNNING → DONE (result)                  seat owner / owner
//   fail     RUNNING → FAILED (reason)                seat owner / owner
//   cancel   QUEUED|WAITING_APPROVAL|RUNNING → CANCELLED
//   retry    FAILED|TIMEOUT → QUEUED (attempts bound)
// Every rejection (access denied / max attempts / bad transition) is also
// audited — "akses tanpa izin ditolak & tercatat" (Plan §9 success criteria).

import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import {
  canTransition,
  allowedTargets,
  isActorAuthorized,
  isApprovalActor,
  leaseDeadline,
  totalAllowedRuns,
  type TaskActionResponse,
  type TaskErrorResponse,
  type TaskStatus,
} from '@/lib/control-plane-core'
import { toTaskDto, toEventDto, sweepExpiredLeases, logEvent } from '@/lib/control-plane-store'
import type { ControlTask } from '@prisma/client'

export const dynamic = 'force-dynamic'

const actionSchema = z.object({
  action: z.enum(['run', 'approve', 'deny', 'complete', 'fail', 'cancel', 'retry']),
  actor: z.string().trim().min(1).max(80),
  result: z.record(z.string(), z.unknown()).optional(),
  reason: z.string().max(1000).optional(),
})

function badTransitionResponse(task: ControlTask, target: string): NextResponse<TaskErrorResponse> {
  return NextResponse.json(
    {
      ok: false,
      error: `transisi ${task.status} → ${target} tidak diizinkan state machine`,
      code: 'BAD_TRANSITION',
      detail: `dari ${task.status} hanya boleh ke: ${allowedTargets(task.status).join(', ') || '(terminal)'}`,
    },
    { status: 409 },
  )
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params

  let raw: unknown
  try {
    raw = await req.json()
  } catch {
    const body: TaskErrorResponse = { ok: false, error: 'body harus JSON valid', code: 'VALIDATION' }
    return NextResponse.json(body, { status: 400 })
  }

  const parsed = actionSchema.safeParse(raw)
  if (!parsed.success) {
    const body: TaskErrorResponse = {
      ok: false,
      error: 'payload tidak valid',
      code: 'VALIDATION',
      detail: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
    }
    return NextResponse.json(body, { status: 400 })
  }

  const { action, actor, result, reason } = parsed.data

  try {
    await sweepExpiredLeases()
    let task = await db.controlTask.findUnique({ where: { id } })
    if (!task) {
      const body: TaskErrorResponse = { ok: false, error: 'task tidak ditemukan', code: 'NOT_FOUND' }
      return NextResponse.json(body, { status: 404 })
    }

    const from = task.status as TaskStatus
    const authorized = isActorAuthorized(actor, task.seat)
    const allowedRuns = totalAllowedRuns(task.maxRetries)

    // ── approval gate actors ────────────────────────────────────────────
    if (action === 'approve' || action === 'deny') {
      if (!isApprovalActor(actor)) {
        await logEvent({
          taskId: id, type: 'ACCESS_DENIED', actor, fromStatus: from,
          message: `${actor} mencoba ${action} — hanya human-owner boleh approve/deny`,
          data: { action },
        })
        const body: TaskErrorResponse = {
          ok: false, error: `${action} hanya boleh oleh human-owner`, code: 'ACCESS_DENIED',
        }
        return NextResponse.json(body, { status: 403 })
      }
    } else if (!authorized) {
      // every other action: seat owner or human-owner override only
      await logEvent({
        taskId: id, type: 'ACCESS_DENIED', actor, fromStatus: from,
        message: `${actor} bukan seat pemilik task (${task.seat}) — aksi ${action} ditolak & tercatat`,
        data: { action, boundSeat: task.seat },
      })
      const body: TaskErrorResponse = {
        ok: false,
        error: `actor "${actor}" tidak berwenang — task terikat seat ${task.seat}`,
        code: 'ACCESS_DENIED',
      }
      return NextResponse.json(body, { status: 403 })
    }

    // ── per-action transitions ──────────────────────────────────────────
    let to: TaskStatus
    let eventType: string
    let message: string
    let data: Record<string, unknown> = {}

    switch (action) {
      case 'run': {
        if (task.requiresApproval && !task.approvedBy && from === 'QUEUED') {
          to = 'WAITING_APPROVAL'
          eventType = 'APPROVAL_REQUIRED'
          message = `run ditahan — tier ${task.tier}/efek eksternal wajib approval human-owner (DL-13 default)`
          data = { tier: task.tier, externalEffect: task.externalEffect }
          break
        }
        if (!canTransition(from, 'RUNNING')) return badTransitionResponse(task, 'RUNNING')
        if (task.attempts + 1 > allowedRuns) {
          await logEvent({
            taskId: id, type: 'MAX_ATTEMPTS_REJECTED', actor, fromStatus: from,
            message: `run ditolak — attempts ${task.attempts}/${allowedRuns} habis`,
            data: { attempts: task.attempts, allowedRuns },
          })
          const body: TaskErrorResponse = {
            ok: false,
            error: `batas eksekusi tercapai (${task.attempts}/${allowedRuns} runs) — buat task baru bila perlu`,
            code: 'MAX_ATTEMPTS',
          }
          return NextResponse.json(body, { status: 409 })
        }
        to = 'RUNNING'
        eventType = 'RUN_STARTED'
        message = `run mulai — lease ${task.timeoutSec}s`
        data = { attempt: task.attempts + 1, allowedRuns, timeoutSec: task.timeoutSec }
        break
      }
      case 'approve': {
        if (!canTransition(from, 'RUNNING')) return badTransitionResponse(task, 'RUNNING')
        if (task.attempts + 1 > allowedRuns) {
          const body: TaskErrorResponse = {
            ok: false,
            error: `batas eksekusi tercapai (${task.attempts}/${allowedRuns} runs)`,
            code: 'MAX_ATTEMPTS',
          }
          return NextResponse.json(body, { status: 409 })
        }
        to = 'RUNNING'
        eventType = 'APPROVED'
        message = `disetujui human-owner — lease ${task.timeoutSec}s dimulai`
        data = { attempt: task.attempts + 1, timeoutSec: task.timeoutSec }
        break
      }
      case 'deny': {
        if (!canTransition(from, 'DENIED')) return badTransitionResponse(task, 'DENIED')
        to = 'DENIED'
        eventType = 'DENIED'
        message = reason ? `ditolak human-owner: ${reason}` : 'ditolak human-owner'
        data = { reason: reason ?? null }
        break
      }
      case 'complete': {
        if (!canTransition(from, 'DONE')) return badTransitionResponse(task, 'DONE')
        to = 'DONE'
        eventType = 'COMPLETED'
        message = 'run selesai — hasil tercatat'
        data = { resultKeys: result ? Object.keys(result) : [] }
        break
      }
      case 'fail': {
        if (!canTransition(from, 'FAILED')) return badTransitionResponse(task, 'FAILED')
        to = 'FAILED'
        eventType = 'FAILED'
        message = reason ? `gagal: ${reason}` : 'gagal (tanpa alasan dicantumkan)'
        data = { reason: reason ?? null, attempt: task.attempts }
        break
      }
      case 'cancel': {
        if (!canTransition(from, 'CANCELLED')) return badTransitionResponse(task, 'CANCELLED')
        to = 'CANCELLED'
        eventType = 'CANCELLED'
        message = reason ? `dibatalkan: ${reason}` : 'dibatalkan'
        data = { reason: reason ?? null }
        break
      }
      case 'retry': {
        if (!canTransition(from, 'QUEUED')) return badTransitionResponse(task, 'QUEUED')
        if (task.attempts >= allowedRuns) {
          await logEvent({
            taskId: id, type: 'MAX_ATTEMPTS_REJECTED', actor, fromStatus: from,
            message: `retry ditolak — attempts ${task.attempts}/${allowedRuns} habis`,
            data: { attempts: task.attempts, allowedRuns },
          })
          const body: TaskErrorResponse = {
            ok: false,
            error: `retry ditolak — batas eksekusi habis (${task.attempts}/${allowedRuns})`,
            code: 'MAX_ATTEMPTS',
          }
          return NextResponse.json(body, { status: 409 })
        }
        to = 'QUEUED'
        eventType = 'RETRY_QUEUED'
        message = `retry — kembali ke antrean (attempt ${task.attempts + 1}/${allowedRuns})`
        data = { attempts: task.attempts, allowedRuns }
        break
      }
    }

    // ── persist ─────────────────────────────────────────────────────────
    const updateData: Parameters<typeof db.controlTask.update>[0]['data'] = {
      status: to,
      leaseUntil: to === 'RUNNING' ? leaseDeadline(task.timeoutSec) : null,
    }
    if (to === 'RUNNING') {
      updateData.attempts = task.attempts + 1
      if (action === 'approve') updateData.approvedBy = actor
    }
    if (action === 'complete') updateData.result = JSON.stringify(result ?? { note: 'no result payload' })
    if (action === 'fail') updateData.failureReason = reason ?? 'unspecified'

    const updated = await db.controlTask.update({ where: { id }, data: updateData })

    const event = await logEvent({
      taskId: id,
      type: eventType,
      actor,
      fromStatus: from,
      toStatus: to,
      message,
      data,
    })

    const body: TaskActionResponse = { ok: true, task: toTaskDto(updated), event: toEventDto(event) }
    return NextResponse.json(body, { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    console.error('[control/tasks/:id/actions POST]', err)
    const body: TaskErrorResponse = { ok: false, error: 'internal error', code: 'INTERNAL' }
    return NextResponse.json(body, { status: 500 })
  }
}
