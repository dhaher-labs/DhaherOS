'use client'

// ── DHAHER-OS P1 — CONTROL PLANE PANEL (Task p1-d) ────────────────────────
// Persistent task engine UI: create tasks from the 595-role registry,
// drive the state machine (run/approve/deny/complete/fail/cancel/retry),
// and read the audit journal. Data flows ONLY through /api/control/* —
// no registry JSON in the client bundle (Plan §15).
//
// Actors: seat actions run as `seat:<seat>`; approve/deny/cancel run as
// 'human-owner' (DL-13 default matrix, conservative).

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Activity,
  Ban,
  CheckCircle2,
  ChevronDown,
  Gauge,
  History,
  Play,
  RefreshCw,
  RotateCcw,
  ScrollText,
  Search,
  ShieldAlert,
  X,
  XCircle,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useToast } from '@/hooks/use-toast'
import type { RoleDef, RolesApiResponse } from '@/lib/registry-types'
import {
  TASK_STATUSES,
  TIMEOUT_OPTIONS,
  STATUS_STYLE,
  RISK_STYLE,
  canRequestExternalEffect,
  deriveRisk,
  totalAllowedRuns,
  type ActionBody,
  type TaskActionResponse,
  type TaskDetailResponse,
  type TaskDto,
  type TaskErrorResponse,
  type TasksListResponse,
  type TaskStatus,
} from '@/lib/control-plane-core'

const SEAT_LABELS: Record<string, string> = {
  commander: 'CMDR HORNET', scout: 'SCOUT', analyst: 'ANALYST', strategist: 'STRATEGIST',
  skeptic: 'SKEPTIC', cto: 'CTO', cfo: 'CFO', moderator: 'MODERATOR',
  synthesizer: 'SYNTH', evolver: 'EVOLVER', architect: 'ARCHITECT',
}

const TIMEOUT_LABELS: Record<number, string> = {
  5: '5 detik', 60: '1 menit', 300: '5 menit', 900: '15 menit', 1800: '30 menit',
}

const ACTION_ERROR_LABEL: Record<TaskErrorResponse['code'], string> = {
  VALIDATION: 'Payload tidak valid',
  NOT_FOUND: 'Task/role tidak ditemukan',
  TIER_VIOLATION: 'Batas izin tier melarang aksi ini',
  BAD_TRANSITION: 'Transisi status tidak diizinkan',
  ACCESS_DENIED: 'Actor tidak berwenang (tercatat di jurnal)',
  MAX_ATTEMPTS: 'Batas eksekusi habis',
  INTERNAL: 'Error internal server',
}

type CreateResponse = { ok: true; task: TaskDto } | TaskErrorResponse

interface ActionDef {
  label: string
  icon: LucideIcon
  action: ActionBody['action']
  actorKind: 'seat' | 'owner'
  className: string
  disabled?: boolean
}

function actionsForTask(t: TaskDto): ActionDef[] {
  const runs = totalAllowedRuns(t.maxRetries)
  const exhausted = t.attempts >= runs
  const seatBtn =
    'rounded border border-zinc-700 px-1.5 py-0.5 font-mono text-[9px] tracking-wider text-zinc-200 transition-colors hover:border-amber-400/40 hover:bg-amber-400/10 disabled:opacity-40'
  switch (t.status) {
    case 'QUEUED':
      return [
        { label: 'RUN', icon: Play, action: 'run', actorKind: 'seat', className: seatBtn },
        { label: 'CANCEL', icon: Ban, action: 'cancel', actorKind: 'owner', className: seatBtn },
      ]
    case 'WAITING_APPROVAL':
      return [
        {
          label: 'APPROVE', icon: CheckCircle2, action: 'approve', actorKind: 'owner',
          className: 'rounded border border-emerald-400/40 px-1.5 py-0.5 font-mono text-[9px] tracking-wider text-emerald-300 transition-colors hover:bg-emerald-400/10',
        },
        {
          label: 'DENY', icon: XCircle, action: 'deny', actorKind: 'owner',
          className: 'rounded border border-red-500/40 px-1.5 py-0.5 font-mono text-[9px] tracking-wider text-red-300 transition-colors hover:bg-red-500/10',
        },
        { label: 'CANCEL', icon: Ban, action: 'cancel', actorKind: 'owner', className: seatBtn },
      ]
    case 'RUNNING':
      return [
        {
          label: 'DONE', icon: CheckCircle2, action: 'complete', actorKind: 'seat',
          className: 'rounded border border-emerald-400/40 px-1.5 py-0.5 font-mono text-[9px] tracking-wider text-emerald-300 transition-colors hover:bg-emerald-400/10',
        },
        {
          label: 'FAIL', icon: XCircle, action: 'fail', actorKind: 'seat',
          className: 'rounded border border-rose-400/40 px-1.5 py-0.5 font-mono text-[9px] tracking-wider text-rose-300 transition-colors hover:bg-rose-400/10',
        },
        { label: 'CANCEL', icon: Ban, action: 'cancel', actorKind: 'owner', className: seatBtn },
      ]
    case 'FAILED':
    case 'TIMEOUT':
      return [
        {
          label: 'RETRY', icon: RotateCcw, action: 'retry', actorKind: 'owner',
          className: seatBtn, disabled: exhausted,
        },
      ]
    default:
      return []
  }
}

export function ControlPlanePanel() {
  const { toast } = useToast()

  // ── task list state ──
  const [tasks, setTasks] = useState<TaskDto[]>([])
  const [stats, setStats] = useState<TasksListResponse['stats'] | null>(null)
  const [statusFilter, setStatusFilter] = useState<TaskStatus | 'ALL'>('ALL')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [retryNonce, setRetryNonce] = useState(0)
  const [acting, setActing] = useState<string | null>(null)
  const listAbortRef = useRef<AbortController | null>(null)

  // ── create form state ──
  const [roleQuery, setRoleQuery] = useState('')
  const [debouncedRoleQuery, setDebouncedRoleQuery] = useState('')
  const [roleMatches, setRoleMatches] = useState<RoleDef[]>([])
  const [pickerOpen, setPickerOpen] = useState(false)
  const [selectedRole, setSelectedRole] = useState<RoleDef | null>(null)
  const [title, setTitle] = useState('')
  const [objective, setObjective] = useState('')
  const [externalEffect, setExternalEffect] = useState(false)
  const [maxRetries, setMaxRetries] = useState('1')
  const [timeoutSec, setTimeoutSec] = useState('300')
  const [creating, setCreating] = useState(false)
  const roleAbortRef = useRef<AbortController | null>(null)

  // ── journal dialog ──
  const [journalTask, setJournalTask] = useState<TaskDto | null>(null)
  const [journalEvents, setJournalEvents] = useState<TaskDetailResponse['events'] | null>(null)

  const refresh = useCallback(
    async (filter: TaskStatus | 'ALL' = statusFilter) => {
      const controller = new AbortController()
      listAbortRef.current?.abort()
      listAbortRef.current = controller
      try {
        const p = new URLSearchParams({ limit: '60' })
        if (filter !== 'ALL') p.set('status', filter)
        const res = await fetch(`/api/control/tasks?${p.toString()}`, { signal: controller.signal })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const data = (await res.json()) as TasksListResponse
        setTasks(data.tasks)
        setStats(data.stats)
        setError(null)
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return
        setError('gagal memuat task — koneksi terputus?')
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    },
    [statusFilter],
  )

  // initial load + retry nonce
  useEffect(() => {
    setLoading(true)
    void refresh(statusFilter)
  }, [statusFilter, retryNonce, refresh])

  // opportunistic poll (paused when tab hidden) — lease sweep rides along
  useEffect(() => {
    const id = setInterval(() => {
      if (!document.hidden) void refresh()
    }, 8000)
    return () => clearInterval(id)
  }, [refresh])

  // role picker debounce
  useEffect(() => {
    const t = setTimeout(() => setDebouncedRoleQuery(roleQuery.trim()), 300)
    return () => clearTimeout(t)
  }, [roleQuery])

  // role picker fetch
  useEffect(() => {
    const controller = new AbortController()
    roleAbortRef.current?.abort()
    roleAbortRef.current = controller
    ;(async () => {
      try {
        const p = new URLSearchParams({ limit: '12' })
        if (debouncedRoleQuery) p.set('q', debouncedRoleQuery)
        const res = await fetch(`/api/registry/roles?${p.toString()}`, { signal: controller.signal })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const data = (await res.json()) as RolesApiResponse
        setRoleMatches(data.roles)
      } catch (err) {
        if (!(err instanceof Error && err.name === 'AbortError')) setRoleMatches([])
      }
    })()
    return () => controller.abort()
  }, [debouncedRoleQuery])

  const act = async (t: TaskDto, action: ActionBody['action'], actorKind: 'seat' | 'owner') => {
    const actor = actorKind === 'seat' ? `seat:${t.seat}` : 'human-owner'
    setActing(`${t.id}:${action}`)
    try {
      const body: ActionBody = { action, actor }
      const res = await fetch(`/api/control/tasks/${t.id}/actions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = (await res.json()) as TaskActionResponse | TaskErrorResponse
      if (!res.ok || !data.ok) {
        const err = data as TaskErrorResponse
        toast({
          title: ACTION_ERROR_LABEL[err.code] ?? 'Aksi gagal',
          description: err.error + (err.detail ? ` — ${err.detail}` : ''),
          variant: 'destructive',
        })
      } else {
        toast({
          title: `${action.toUpperCase()} → ${data.task.status}`,
          description: `${data.task.title} · event tercatat di jurnal`,
        })
      }
      await refresh()
    } catch {
      toast({ title: 'Aksi gagal', description: 'koneksi ke control plane terputus', variant: 'destructive' })
    } finally {
      setActing(null)
    }
  }

  const createTask = async () => {
    if (!selectedRole || title.trim().length < 3 || creating) return
    setCreating(true)
    try {
      const res = await fetch('/api/control/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roleKey: selectedRole.id,
          title: title.trim(),
          objective: objective.trim() || undefined,
          externalEffect,
          maxRetries: parseInt(maxRetries, 10),
          timeoutSec: parseInt(timeoutSec, 10),
        }),
      })
      const data = (await res.json()) as CreateResponse
      if (!res.ok || !data.ok) {
        const err = data as TaskErrorResponse
        toast({
          title: ACTION_ERROR_LABEL[err.code] ?? 'Task gagal dibuat',
          description: err.error + (err.detail ? ` — ${err.detail}` : ''),
          variant: 'destructive',
        })
      } else {
        toast({
          title: `TASK DIBUAT → ${data.task.status}`,
          description: `${data.task.title} · ${data.task.roleName} → seat ${SEAT_LABELS[data.task.seat] ?? data.task.seat}`,
        })
        setTitle('')
        setObjective('')
        setExternalEffect(false)
        setSelectedRole(null)
        setRoleQuery('')
        await refresh()
      }
    } catch {
      toast({ title: 'Task gagal dibuat', description: 'koneksi ke control plane terputus', variant: 'destructive' })
    } finally {
      setCreating(false)
    }
  }

  const openJournal = async (t: TaskDto) => {
    setJournalTask(t)
    setJournalEvents(null)
    try {
      const res = await fetch(`/api/control/tasks/${t.id}`)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = (await res.json()) as TaskDetailResponse
      setJournalEvents(data.events)
    } catch {
      setJournalEvents([])
    }
  }

  const selectedRisk = selectedRole ? deriveRisk(selectedRole.tier) : null
  const externalAllowed = selectedRole ? canRequestExternalEffect(selectedRole.tier) : false
  const visibleStatuses = stats
    ? (TASK_STATUSES.filter((s) => stats[s] > 0) as TaskStatus[])
    : []

  return (
    <section aria-label="Control plane task engine" className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4">
      <h2 className="mb-3 flex items-center gap-2 font-mono text-xs font-bold tracking-[0.2em] text-zinc-300">
        <Gauge className="h-4 w-4 text-amber-400" /> CONTROL PLANE
        <span className="ml-auto text-[10px] tracking-widest text-zinc-600">
          P1 · {stats ? `${stats.ALL} TASK` : '…'}
        </span>
      </h2>

      {/* stats strip */}
      <div className="flex flex-wrap gap-1" role="group" aria-label="Filter status task">
        <button
          type="button"
          onClick={() => setStatusFilter('ALL')}
          aria-pressed={statusFilter === 'ALL'}
          className={`rounded border px-1.5 py-0.5 font-mono text-[9px] tracking-wider transition-colors ${
            statusFilter === 'ALL'
              ? 'border-amber-400/40 bg-amber-400/10 text-amber-300'
              : 'border-zinc-800 bg-zinc-950/60 text-zinc-500 hover:border-zinc-700'
          }`}
        >
          ALL {stats ? stats.ALL : '…'}
        </button>
        {visibleStatuses.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setStatusFilter(statusFilter === s ? 'ALL' : s)}
            aria-pressed={statusFilter === s}
            className={`rounded border px-1.5 py-0.5 font-mono text-[9px] tracking-wider transition-colors ${
              statusFilter === s ? 'border-amber-400/40 bg-amber-400/10 text-amber-300' : STATUS_STYLE[s]
            }`}
          >
            {s} {stats[s]}
          </button>
        ))}
      </div>

      {/* ── create form ── */}
      <div className="mt-3 rounded-lg border border-zinc-800/80 bg-zinc-950/50 p-2.5">
        <p className="mb-2 flex items-center gap-1.5 font-mono text-[9px] tracking-widest text-zinc-600">
          <Activity className="h-3 w-3" /> TASK BARU DARI REGISTRY
        </p>

        {/* role picker */}
        {selectedRole ? (
          <div className="flex items-start justify-between gap-2 rounded border border-amber-400/30 bg-amber-400/5 px-2 py-1.5">
            <div className="min-w-0">
              <p className="truncate font-mono text-[11px] font-bold text-zinc-200">
                {selectedRole.name} <span className="text-zinc-600">#{selectedRole.id}</span>
              </p>
              <p className="truncate text-[10px] text-zinc-500">
                {selectedRole.division} · seat {SEAT_LABELS[selectedRole.seat] ?? selectedRole.seat} ·{' '}
                <span className={`uppercase ${RISK_STYLE[deriveRisk(selectedRole.tier)]}`}>{deriveRisk(selectedRole.tier)}</span>
                {selectedRole.tier === 'executive' || selectedRole.tier === 'lead' ? ' · approval gate' : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() => { setSelectedRole(null); setRoleQuery('') }}
              aria-label="Ganti role"
              className="shrink-0 text-zinc-600 transition-colors hover:text-zinc-300"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-600" />
            <Input
              value={roleQuery}
              onChange={(e) => { setRoleQuery(e.target.value); setPickerOpen(true) }}
              onFocus={() => setPickerOpen(true)}
              placeholder="cari role untuk task baru…"
              aria-label="Cari role untuk task baru"
              className="h-8 border-zinc-800 bg-zinc-950/60 pl-8 pr-8 font-mono text-xs text-zinc-200 placeholder:text-zinc-600 focus-visible:ring-amber-400/30"
            />
            {pickerOpen && (
              <div className="absolute inset-x-0 top-full z-20 mt-1 max-h-40 overflow-y-auto rounded-md border border-zinc-800 bg-zinc-950 shadow-xl nexus-scroll">
                {roleMatches.length === 0 ? (
                  <p className="px-2.5 py-2 text-[10px] text-zinc-600">tidak ada role cocok</p>
                ) : (
                  roleMatches.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => { setSelectedRole(r); setPickerOpen(false); setRoleQuery('') }}
                      className="flex w-full items-baseline justify-between gap-2 px-2.5 py-1.5 text-left transition-colors hover:bg-amber-400/5"
                    >
                      <span className="truncate font-mono text-[10.5px] text-zinc-200">{r.name}</span>
                      <span className="shrink-0 font-mono text-[9px] text-zinc-600">
                        #{r.id} · {r.tier}
                      </span>
                    </button>
                  ))
                )}
                <button
                  type="button"
                  onClick={() => setPickerOpen(false)}
                  className="flex w-full items-center justify-center gap-1 border-t border-zinc-800/60 px-2 py-1 font-mono text-[9px] text-zinc-600 hover:text-zinc-400"
                >
                  <ChevronDown className="h-3 w-3" /> tutup
                </button>
              </div>
            )}
          </div>
        )}

        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="judul task (min 3 karakter)…"
          aria-label="Judul task"
          className="mt-2 h-8 border-zinc-800 bg-zinc-950/60 font-mono text-xs text-zinc-200 placeholder:text-zinc-600 focus-visible:ring-amber-400/30"
        />
        <Textarea
          value={objective}
          onChange={(e) => setObjective(e.target.value)}
          placeholder="tujuan / instruksi (opsional)…"
          aria-label="Tujuan task"
          rows={2}
          className="mt-2 resize-none border-zinc-800 bg-zinc-950/60 font-mono text-xs text-zinc-200 placeholder:text-zinc-600 focus-visible:ring-amber-400/30"
        />

        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
          <div className="col-span-2 flex items-center gap-2 sm:col-span-1">
            <Switch
              id="cp-external"
              checked={externalEffect}
              onCheckedChange={setExternalEffect}
              disabled={!externalAllowed || !selectedRole}
              aria-label="Minta efek eksternal"
              className="data-[state=checked]:bg-amber-500"
            />
            <Label
              htmlFor="cp-external"
              className={`font-mono text-[9px] tracking-wider ${externalAllowed ? 'text-zinc-400' : 'text-zinc-600'} flex items-center gap-1`}
            >
              {externalAllowed ? (
                'EFEK EKSTERNAL'
              ) : (
                <>
                  <ShieldAlert className="h-3 w-3" /> EKSTERNAL TERKUNCI
                </>
              )}
            </Label>
          </div>
          <Select value={maxRetries} onValueChange={setMaxRetries}>
            <SelectTrigger aria-label="Maksimum retry" className="h-8 border-zinc-800 bg-zinc-950/60 font-mono text-[10px] text-zinc-300">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="border-zinc-800 bg-zinc-950 text-zinc-300">
              {['0', '1', '2', '3'].map((v) => (
                <SelectItem key={v} value={v} className="font-mono text-[10px]">
                  retry maks {v}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={timeoutSec} onValueChange={setTimeoutSec}>
            <SelectTrigger aria-label="Timeout lease" className="h-8 border-zinc-800 bg-zinc-950/60 font-mono text-[10px] text-zinc-300">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="border-zinc-800 bg-zinc-950 text-zinc-300">
              {TIMEOUT_OPTIONS.map((v) => (
                <SelectItem key={v} value={String(v)} className="font-mono text-[10px]">
                  lease {TIMEOUT_LABELS[v]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <Button
          type="button"
          onClick={createTask}
          disabled={creating || !selectedRole || title.trim().length < 3}
          className="mt-2.5 h-8 w-full rounded border border-amber-400/40 bg-amber-400/10 font-mono text-[10px] tracking-[0.2em] text-amber-300 transition-colors hover:bg-amber-400/20 disabled:opacity-40"
        >
          {creating ? 'MEMBUAT…' : '＋ BUAT TASK'}
        </Button>
      </div>

      {/* ── task list ── */}
      {loading ? (
        <div className="mt-3 space-y-1.5" aria-hidden="true">
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="h-12 animate-pulse rounded bg-zinc-800/60" />
          ))}
        </div>
      ) : error ? (
        <div className="mt-3 flex items-center gap-2">
          <p className="text-[10px] text-rose-400">{error}</p>
          <button
            type="button"
            onClick={() => setRetryNonce((n) => n + 1)}
            className="rounded border border-zinc-800 px-2 py-1 font-mono text-[10px] text-amber-400/90 transition-colors hover:border-amber-400/30 hover:bg-amber-400/5"
          >
            COBA LAGI
          </button>
        </div>
      ) : tasks.length === 0 ? (
        <p className="mt-3 text-[10px] text-zinc-600">
          belum ada task — buat dari role di atas; state machine, audit log, lease/timeout/retry aktif.
        </p>
      ) : (
        <ul className="mt-3 max-h-96 space-y-1.5 overflow-y-auto pr-1 nexus-scroll">
          {tasks.map((t) => {
            const runs = totalAllowedRuns(t.maxRetries)
            const actions = actionsForTask(t)
            const leaseLeft = t.leaseUntil ? Math.max(0, Math.ceil((new Date(t.leaseUntil).getTime() - Date.now()) / 1000)) : null
            return (
              <li key={t.id} className="rounded-lg border border-zinc-800/80 bg-zinc-950/50 px-2.5 py-2">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate font-mono text-[11.5px] font-bold text-zinc-200">{t.title}</span>
                  <span className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[8.5px] tracking-wider ${STATUS_STYLE[t.status]}`}>
                    {t.status}
                  </span>
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[9px] text-zinc-500">
                  <span className="text-zinc-400">{t.roleName}</span>
                  <span>→ seat {SEAT_LABELS[t.seat] ?? t.seat}</span>
                  <span className={RISK_STYLE[t.risk]}>{t.risk}</span>
                  {t.requiresApproval && <span className="text-amber-400/80">gate</span>}
                  <span>
                    attempt {t.attempts}/{runs}
                  </span>
                  {t.status === 'RUNNING' && leaseLeft !== null && (
                    <span className="text-lime-400/80">lease {leaseLeft}s</span>
                  )}
                  {t.leaseExpired && t.status === 'RUNNING' && <span className="text-orange-300">lease expired</span>}
                </div>
                {(actions.length > 0 || t.status === 'DONE' || t.status === 'CANCELLED' || t.status === 'DENIED') && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-1">
                    {actions.map((a) => (
                      <button
                        key={a.label}
                        type="button"
                        disabled={acting !== null || a.disabled}
                        onClick={() => void act(t, a.action, a.actorKind)}
                        title={a.disabled ? `batas eksekusi habis (${t.attempts}/${runs})` : undefined}
                        className={`inline-flex items-center gap-1 ${a.className}`}
                      >
                        <a.icon className="h-3 w-3" />
                        {acting === `${t.id}:${a.action}` ? '…' : a.label}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => void openJournal(t)}
                      className="ml-auto inline-flex items-center gap-1 rounded border border-zinc-800 px-1.5 py-0.5 font-mono text-[9px] tracking-wider text-zinc-400 transition-colors hover:border-amber-400/30 hover:bg-amber-400/5"
                    >
                      <History className="h-3 w-3" /> JURNAL
                    </button>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}

      <p className="mt-2 flex items-center gap-1.5 font-mono text-[9px] text-zinc-600">
        <RefreshCw className="h-3 w-3" /> auto-refresh 8s · lease sweep lazy · DL-13 default matrix
      </p>

      {/* ── journal dialog ── */}
      {journalTask && (
        <Dialog open onOpenChange={(open) => { if (!open) setJournalTask(null) }}>
          <DialogContent className="max-h-[85vh] max-w-md overflow-y-auto border-zinc-800 bg-zinc-950 text-zinc-100 sm:max-w-md nexus-scroll">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 font-mono text-[12.5px] font-bold tracking-wider text-zinc-100">
                <ScrollText className="h-4 w-4 text-amber-400" /> {journalTask.title}
              </DialogTitle>
              <DialogDescription className="text-[10px] text-zinc-500">
                {journalTask.roleName} #{journalTask.roleKey} · seat {SEAT_LABELS[journalTask.seat] ?? journalTask.seat} ·{' '}
                <span className={RISK_STYLE[journalTask.risk]}>{journalTask.risk}</span>
                {journalTask.failureReason ? ` · gagal: ${journalTask.failureReason}` : ''}
              </DialogDescription>
            </DialogHeader>
            {journalEvents === null ? (
              <div className="space-y-1.5" aria-hidden="true">
                {Array.from({ length: 3 }, (_, i) => (
                  <div key={i} className="h-8 animate-pulse rounded bg-zinc-800/60" />
                ))}
              </div>
            ) : journalEvents.length === 0 ? (
              <p className="text-[10px] text-zinc-600">jurnal kosong</p>
            ) : (
              <ol className="space-y-1.5">
                {journalEvents.map((e) => (
                  <li key={e.id} className="rounded border border-zinc-800/80 bg-zinc-900/50 px-2 py-1.5">
                    <div className="flex items-baseline justify-between gap-2 font-mono text-[9px]">
                      <span className="font-bold tracking-wider text-amber-300/90">{e.type}</span>
                      <span className="text-zinc-600">
                        {new Date(e.createdAt).toLocaleTimeString('en-GB')} · {e.actor}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[10.5px] leading-snug text-zinc-400">{e.message}</p>
                    {e.fromStatus && e.toStatus && e.fromStatus !== e.toStatus && (
                      <p className="font-mono text-[8.5px] text-zinc-600">
                        {e.fromStatus} → {e.toStatus}
                      </p>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </DialogContent>
        </Dialog>
      )}
    </section>
  )
}
