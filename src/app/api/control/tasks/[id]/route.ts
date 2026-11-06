// ── DHAHER-OS P1 — /api/control/tasks/[id] ───────────────────────────────
// GET : task detail + full audit event trail (lazy lease sweep first).

import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import type { TaskDetailResponse, TaskErrorResponse } from '@/lib/control-plane-core'
import { toTaskDto, toEventDto, sweepExpiredLeases } from '@/lib/control-plane-store'

export const dynamic = 'force-dynamic'

export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  try {
    await sweepExpiredLeases()

    const task = await db.controlTask.findUnique({ where: { id } })
    if (!task) {
      const body: TaskErrorResponse = { ok: false, error: 'task tidak ditemukan', code: 'NOT_FOUND' }
      return NextResponse.json(body, { status: 404 })
    }

    const events = await db.taskEvent.findMany({
      where: { taskId: id },
      orderBy: { createdAt: 'asc' },
    })

    const body: TaskDetailResponse = {
      ok: true,
      task: toTaskDto(task),
      events: events.map(toEventDto),
    }
    return NextResponse.json(body, { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    console.error('[control/tasks/:id GET]', err)
    const body: TaskErrorResponse = { ok: false, error: 'internal error', code: 'INTERNAL' }
    return NextResponse.json(body, { status: 500 })
  }
}
