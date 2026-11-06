// ── DHAHER-OS P1 — /api/control/tasks ────────────────────────────────────
// GET  : list tasks (lazy lease sweep + status stats). Query: status, limit.
// POST : create task — classification fields ALWAYS derive from the role
//        registry (never the client), tier policy enforced (DL-13 default).

import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import {
  TIMEOUT_OPTIONS,
  MAX_RETRIES_LIMIT,
  canRequestExternalEffect,
  type TasksListResponse,
} from '@/lib/control-plane-core'
import { findRole, deriveTaskFields } from '@/lib/control-plane'
import { toTaskDto, toEventDto, sweepExpiredLeases, computeStats, logEvent } from '@/lib/control-plane-store'

export const dynamic = 'force-dynamic'

const createSchema = z.object({
  roleKey: z.number().int().positive(),
  title: z.string().trim().min(3).max(140),
  objective: z.string().max(4000).optional(),
  externalEffect: z.boolean().optional().default(false),
  maxRetries: z.number().int().min(0).max(MAX_RETRIES_LIMIT).optional().default(1),
  timeoutSec: z
    .number()
    .int()
    .refine((v): v is (typeof TIMEOUT_OPTIONS)[number] => (TIMEOUT_OPTIONS as readonly number[]).includes(v), {
      message: `timeoutSec must be one of ${TIMEOUT_OPTIONS.join(', ')}`,
    })
    .optional()
    .default(300),
  payload: z.record(z.string(), z.unknown()).optional().default({}),
})

// ── GET list ───────────────────────────────────────────────────────────────

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams
    const status = (sp.get('status') ?? '').trim().toUpperCase()
    const limit = Math.min(Math.max(parseInt(sp.get('limit') ?? '60', 10) || 60, 1), 200)

    const sweep = await sweepExpiredLeases()
    const [tasks, stats] = await Promise.all([
      db.controlTask.findMany({
        where: status ? { status } : undefined,
        orderBy: { updatedAt: 'desc' },
        take: limit,
      }),
      computeStats(),
    ])

    const body: TasksListResponse = {
      ok: true,
      total: stats.ALL,
      tasks: tasks.map(toTaskDto),
      stats,
      swept: sweep.swept,
    }
    return NextResponse.json(body, { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    console.error('[control/tasks GET]', err)
    return NextResponse.json({ ok: false, error: 'internal error', code: 'INTERNAL' }, { status: 500 })
  }
}

// ── POST create ────────────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
  let raw: unknown
  try {
    raw = await req.json()
  } catch {
    return NextResponse.json(
      { ok: false, error: 'body harus JSON valid', code: 'VALIDATION' },
      { status: 400 },
    )
  }

  const parsed = createSchema.safeParse(raw)
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: 'payload tidak valid',
        code: 'VALIDATION',
        detail: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
      },
      { status: 400 },
    )
  }

  const input = parsed.data

  try {
    const role = findRole(input.roleKey)
    if (!role) {
      return NextResponse.json(
        { ok: false, error: `role #${input.roleKey} tidak ada di registry`, code: 'NOT_FOUND' },
        { status: 404 },
      )
    }

    const fields = deriveTaskFields(role)

    // tier policy (Plan §9 permission): read_only tiers never get external effects
    if (input.externalEffect && !canRequestExternalEffect(fields.tier)) {
      return NextResponse.json(
        {
          ok: false,
          error: `tier "${fields.tier}" tidak boleh meminta efek eksternal (batas izin registry)`,
          code: 'TIER_VIOLATION',
          detail: `role ${role.name}: ${role.permission}`,
        },
        { status: 422 },
      )
    }

    const requiresApproval = input.externalEffect || fields.risk === 'gated'

    const task = await db.controlTask.create({
      data: {
        title: input.title,
        objective: input.objective ?? '',
        roleKey: role.id,
        roleName: fields.roleName,
        division: fields.division,
        domain: fields.domain,
        scale: fields.scale,
        tier: fields.tier,
        seat: fields.seat,
        status: 'QUEUED',
        risk: fields.risk,
        externalEffect: input.externalEffect,
        requiresApproval,
        maxRetries: input.maxRetries,
        timeoutSec: input.timeoutSec,
        payload: JSON.stringify(input.payload ?? {}),
        createdBy: 'human-owner',
      },
    })

    const event = await logEvent({
      taskId: task.id,
      type: 'CREATE',
      actor: 'human-owner',
      toStatus: 'QUEUED',
      message: `task dibuat untuk role ${role.name} (#${role.id}) — seat ${fields.seat}, tier ${fields.tier}`,
      data: {
        roleKey: role.id,
        division: fields.division,
        risk: fields.risk,
        requiresApproval,
        externalEffect: input.externalEffect,
        maxRetries: input.maxRetries,
        timeoutSec: input.timeoutSec,
      },
    })

    return NextResponse.json({ ok: true, task: toTaskDto(task), event: toEventDto(event) }, { status: 201 })
  } catch (err) {
    console.error('[control/tasks POST]', err)
    return NextResponse.json({ ok: false, error: 'internal error', code: 'INTERNAL' }, { status: 500 })
  }
}
