'use client'

// ── DHAHER-OS — Role Registry Panel (Task 3-b) ────────────────────────────
// Operator browser for the 595-role DhaherOS registry (Plan §9 RoleDefinition).
// Data flows exclusively through GET /api/registry/roles — no server-side JSON
// imports in the client bundle (Plan §15: config-driven, not persona sprawl).

import { useEffect, useRef, useState } from 'react'
import { Building2, FolderGit2, Network, Search, User, X } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { OSScale, RegistryTier, RoleDef, RolesApiResponse } from '@/lib/registry-types'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'

const SEAT_LABELS: Record<string, string> = {
  commander: 'CMDR HORNET', scout: 'SCOUT', analyst: 'ANALYST', strategist: 'STRATEGIST',
  skeptic: 'SKEPTIC', cto: 'CTO', cfo: 'CFO', moderator: 'MODERATOR',
  synthesizer: 'SYNTH', evolver: 'EVOLVER', architect: 'ARCHITECT',
}

const TIERS: RegistryTier[] = ['executive', 'lead', 'senior', 'officer', 'agent']

const TIER_COLOR: Record<RegistryTier, string> = {
  executive: 'text-amber-400',
  lead: 'text-emerald-400',
  senior: 'text-teal-300',
  officer: 'text-zinc-400',
  agent: 'text-violet-400',
}

const SCALE_ICON: Record<OSScale, LucideIcon> = {
  personal: User,
  project: FolderGit2,
  institution: Building2,
}

const PAGE_SIZE = 80

function buildParams(q: string, division: string | null, tier: RegistryTier | null, offset: number): string {
  const p = new URLSearchParams()
  if (q) p.set('q', q)
  if (division) p.set('division', division)
  if (tier) p.set('tier', tier)
  p.set('limit', String(PAGE_SIZE))
  p.set('offset', String(offset))
  return p.toString()
}

function SkeletonRows() {
  return (
    <div className="mt-2 space-y-1.5" aria-hidden="true">
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} className="h-10 animate-pulse rounded bg-zinc-800/60" />
      ))}
    </div>
  )
}

export function RoleRegistryPanel() {
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [division, setDivision] = useState<string | null>(null)
  const [tier, setTier] = useState<RegistryTier | null>(null)
  const [roles, setRoles] = useState<RoleDef[]>([])
  const [total, setTotal] = useState<number | null>(null)
  const [filtered, setFiltered] = useState<number | null>(null)
  const [divisions, setDivisions] = useState<RolesApiResponse['meta']['divisions']>([])
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [retryNonce, setRetryNonce] = useState(0)
  const [selected, setSelected] = useState<RoleDef | null>(null)
  const abortRef = useRef<AbortController | null>(null)

  // debounce free-text search (300ms) before hitting the API
  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(query.trim()), 300)
    return () => clearTimeout(t)
  }, [query])

  // fresh fetch on mount + whenever debounced query / filters change
  useEffect(() => {
    const controller = new AbortController()
    abortRef.current?.abort()
    abortRef.current = controller
    let alive = true

    setLoading(true)
    setError(null)

    ;(async () => {
      try {
        const res = await fetch(`/api/registry/roles?${buildParams(debouncedQuery, division, tier, 0)}`, {
          signal: controller.signal,
        })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const data = (await res.json()) as RolesApiResponse
        if (!alive) return
        setRoles(data.roles)
        setTotal(data.total)
        setFiltered(data.filtered)
        setDivisions(data.meta.divisions)
      } catch (err) {
        if (!alive || (err instanceof Error && err.name === 'AbortError')) return
        setError('gagal memuat registry — koneksi terputus?')
      } finally {
        if (alive) setLoading(false)
      }
    })()

    return () => {
      alive = false
      controller.abort()
    }
  }, [debouncedQuery, division, tier, retryNonce])

  const loadMore = async () => {
    if (loadingMore || loading || error) return
    setLoadingMore(true)
    const controller = new AbortController()
    abortRef.current = controller
    try {
      const res = await fetch(
        `/api/registry/roles?${buildParams(debouncedQuery, division, tier, roles.length)}`,
        { signal: controller.signal },
      )
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = (await res.json()) as RolesApiResponse
      setRoles((prev) => {
        const seen = new Set(prev.map((r) => r.id))
        return [...prev, ...data.roles.filter((r) => !seen.has(r.id))]
      })
      setFiltered(data.filtered)
      setTotal(data.total)
    } catch (err) {
      if (!(err instanceof Error && err.name === 'AbortError')) {
        setError('gagal memuat halaman berikutnya')
      }
    } finally {
      setLoadingMore(false)
    }
  }

  const metaLoaded = divisions.length > 0

  return (
    <section aria-label="Role registry" className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4">
      <h2 className="mb-3 flex items-center gap-2 font-mono text-xs font-bold tracking-[0.2em] text-zinc-300">
        <Network className="h-4 w-4 text-amber-400" /> ROLE REGISTRY
        <span className="ml-auto text-[10px] tracking-widest text-zinc-600">
          {total === null ? '… ROLES' : `${total} ROLES`} · 27 DIVISI
        </span>
      </h2>

      {/* search */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-600" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="cari role / divisi / capability…"
          aria-label="Cari role, divisi, atau capability"
          className="h-8 border-zinc-800 bg-zinc-950/60 pl-8 pr-8 font-mono text-xs text-zinc-200 placeholder:text-zinc-600 focus-visible:ring-amber-400/30"
        />
        {query !== '' && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Hapus pencarian"
            className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-600 transition-colors hover:text-zinc-300"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* division filter pills (single-select) */}
      <div className="mt-2 flex max-h-24 flex-wrap gap-1 overflow-y-auto pr-1" role="group" aria-label="Filter divisi">
        {metaLoaded ? (
          divisions.map((d) => {
            const active = division === d.name
            return (
              <button
                key={d.no}
                type="button"
                onClick={() => setDivision(active ? null : d.name)}
                aria-pressed={active}
                className={`rounded border px-1.5 py-0.5 font-mono text-[9px] tracking-wider transition-colors ${
                  active
                    ? 'border-amber-400/40 bg-amber-400/10 text-amber-300'
                    : 'border-zinc-800 bg-zinc-950/60 text-zinc-500 hover:border-zinc-700'
                }`}
              >
                {d.no}. {d.name}
              </button>
            )
          })
        ) : (
          <div className="h-4 w-full animate-pulse rounded bg-zinc-800/60" />
        )}
      </div>

      {/* tier filter pills (single-select) */}
      <div className="mt-1.5 flex flex-wrap gap-1" role="group" aria-label="Filter tier">
        {TIERS.map((t) => {
          const active = tier === t
          return (
            <button
              key={t}
              type="button"
              onClick={() => setTier(active ? null : t)}
              aria-pressed={active}
              className={`rounded border px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider transition-colors ${
                active
                  ? 'border-amber-400/40 bg-amber-400/10 text-amber-300'
                  : 'border-zinc-800 bg-zinc-950/60 text-zinc-500 hover:border-zinc-700'
              }`}
            >
              {t}
            </button>
          )
        })}
      </div>

      {/* result count */}
      <p className="mt-2 font-mono text-[9.5px] text-zinc-600">
        {loading && filtered === null ? '…' : filtered ?? 0} / {total ?? '…'} roles
        {division !== null && <> · divisi: {division}</>}
      </p>

      {loading ? (
        <SkeletonRows />
      ) : error ? (
        <div className="mt-2 flex items-center gap-2">
          <p className="text-[10px] text-rose-400">{error}</p>
          <button
            type="button"
            onClick={() => setRetryNonce((n) => n + 1)}
            className="rounded border border-zinc-800 px-2 py-1 font-mono text-[10px] text-amber-400/90 transition-colors hover:border-amber-400/30 hover:bg-amber-400/5"
          >
            COBA LAGI
          </button>
        </div>
      ) : roles.length === 0 ? (
        <p className="mt-2 text-[10px] text-zinc-600">tidak ada role yang cocok</p>
      ) : (
        <>
          <ul className="mt-2 max-h-96 space-y-1.5 overflow-y-auto pr-1">
            {roles.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  onClick={() => setSelected(r)}
                  className="w-full rounded-lg border border-zinc-800/80 bg-zinc-950/50 px-2.5 py-2 text-left transition-colors hover:border-amber-400/30 hover:bg-amber-400/5"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate font-mono text-[11.5px] font-bold text-zinc-200">{r.name}</span>
                    <span className="shrink-0 font-mono text-[9px] text-zinc-600">#{r.id}</span>
                  </div>
                  <div className="truncate text-[10px] text-zinc-500">
                    {r.division} · {r.domain}
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5">
                    <span className={`font-mono text-[9px] uppercase tracking-wider ${TIER_COLOR[r.tier]}`}>
                      {r.tier}
                    </span>
                    <span className="font-mono text-[9px] text-zinc-600">→ seat {SEAT_LABELS[r.seat] ?? r.seat}</span>
                  </div>
                </button>
              </li>
            ))}
          </ul>

          {filtered !== null && filtered > roles.length && (
            <button
              type="button"
              onClick={loadMore}
              disabled={loadingMore}
              className="mt-2 w-full rounded border border-zinc-800 px-2 py-1 font-mono text-[10px] text-amber-400/90 transition-colors hover:border-amber-400/30 hover:bg-amber-400/5 disabled:opacity-50"
            >
              {loadingMore ? 'MEMUAT…' : 'TAMPILKAN LEBIH BANYAK'}
            </button>
          )}
        </>
      )}

      {selected && <RoleDetailDialog role={selected} onClose={() => setSelected(null)} />}
    </section>
  )
}

// ── Role detail dialog ─────────────────────────────────────────────────────

function RoleDetailDialog({ role, onClose }: { role: RoleDef; onClose: () => void }) {
  const ScaleIcon = SCALE_ICON[role.scale]
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent className="max-h-[85vh] max-w-md overflow-y-auto border-zinc-800 bg-zinc-950 text-zinc-100 sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-mono text-[12.5px] font-bold tracking-wider text-zinc-100">
            {role.name} <span className="text-zinc-500">#{role.id}</span>
          </DialogTitle>
          <DialogDescription className="text-[10px] text-zinc-500">
            {role.division}
            {role.subgroup ? ` — ${role.subgroup}` : ''}
          </DialogDescription>
        </DialogHeader>

        {/* meta grid */}
        <div className="grid grid-cols-2 gap-x-4 gap-y-2 font-mono text-[10px]">
          <div>
            <div className="text-[9px] tracking-widest text-zinc-600">DOMAIN</div>
            <div className="text-zinc-300">{role.domain}</div>
          </div>
          <div>
            <div className="text-[9px] tracking-widest text-zinc-600">SKALA OS</div>
            <div className="flex items-center gap-1 text-zinc-300">
              <ScaleIcon className="h-3 w-3 text-amber-400" /> {role.scale.toUpperCase()}
            </div>
          </div>
          <div>
            <div className="text-[9px] tracking-widest text-zinc-600">TIER</div>
            <div className={`uppercase tracking-wider ${TIER_COLOR[role.tier]}`}>{role.tier}</div>
          </div>
          <div>
            <div className="text-[9px] tracking-widest text-zinc-600">SEAT EKSEKUSI</div>
            <div className="text-zinc-300">{SEAT_LABELS[role.seat] ?? role.seat}</div>
            {role.phases.length > 0 && (
              <div className="mt-0.5 text-[9px] text-zinc-500">{role.phases.join(' → ')}</div>
            )}
          </div>
        </div>

        <div>
          <div className="mb-1 font-mono text-[9px] tracking-widest text-zinc-600">CAPABILITIES</div>
          <div className="flex flex-wrap gap-1">
            {role.capabilities.map((c) => (
              <span
                key={c}
                className="rounded bg-zinc-800/80 px-1.5 py-0.5 font-mono text-[9px] tracking-wider text-zinc-400"
              >
                {c}
              </span>
            ))}
          </div>
        </div>

        <div>
          <div className="mb-1 font-mono text-[9px] tracking-widest text-zinc-600">BATAS IZIN</div>
          <p className="text-[10.5px] leading-relaxed text-zinc-400">{role.permission}</p>
        </div>

        <div>
          <div className="mb-1 font-mono text-[9px] tracking-widest text-zinc-600">KRITERIA SUKSES</div>
          <p className="text-[10.5px] leading-relaxed text-zinc-400">{role.successCriteria}</p>
        </div>

        <p className="text-[9px] text-zinc-600">
          RoleDefinition v1 · config-driven (bukan persona statis) · Plan §9
        </p>
      </DialogContent>
    </Dialog>
  )
}
