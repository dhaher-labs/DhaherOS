'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import { Activity, KeyRound, MessagesSquare, Network, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useNexus } from '@/lib/store'
import { useVault } from '@/lib/vault'
import { AGENTS } from '@/lib/agents'

interface HeaderProps {
  onOpenFusion: () => void
  onOpenUplink: () => void
}

export function Header({ onOpenFusion, onOpenUplink }: HeaderProps) {
  const archive = useNexus((s) => s.archive)
  const lessons = useNexus((s) => s.lessons)
  const vaultStatus = useVault((s) => s.status)
  const [time, setTime] = useState('')
  const [online, setOnline] = useState<boolean | null>(null)

  useEffect(() => {
    const fmt = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    })
    const tick = () => setTime(`${fmt.format(new Date())} WIB`)
    tick()
    const i = setInterval(tick, 1000)
    return () => clearInterval(i)
  }, [])

  useEffect(() => {
    let alive = true
    const probe = () =>
      fetch('/api/health')
        .then((r) => r.ok)
        .then((ok) => alive && setOnline(ok))
        .catch(() => alive && setOnline(false))
    probe()
    const i = setInterval(probe, 60_000)
    return () => {
      alive = false
      clearInterval(i)
    }
  }, [])

  return (
    <header className="sticky top-0 z-40 border-b border-zinc-800/80 bg-zinc-950 pt-[env(safe-area-inset-top)] sm:bg-zinc-950/85 sm:pt-0 sm:backdrop-blur-md">
      <div className="mx-auto flex w-full max-w-[1680px] items-center gap-3 px-3 py-2.5 sm:px-6">
        <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-amber-400/30 bg-amber-400/10">
          <Image src="/hornet.png" alt="DhaherOS control plane emblem" width={30} height={30} className="rounded" priority />
        </div>
        <div className="min-w-0">
          <h1 className="truncate text-[11px] font-bold tracking-[0.14em] text-amber-400 sm:text-base sm:tracking-[0.22em]">
            DHAHER-OS CONTROL PLANE
          </h1>
          <p className="hidden truncate text-[10px] font-medium tracking-[0.18em] text-zinc-500 sm:block">
            BLACKHORNET NEXUS RUNTIME · PERSONAL / PROJECT / INSTITUTION OS
          </p>
        </div>

        <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
          <div className="hidden items-center gap-3 rounded-lg border border-zinc-800 bg-zinc-900/60 px-3 py-1.5 font-mono text-[11px] md:flex">
            <span className="flex items-center gap-1.5" aria-live="polite">
              <span
                className={`h-1.5 w-1.5 rounded-full ${online === null ? 'bg-zinc-500 animate-pulse' : online ? 'bg-emerald-400' : 'bg-rose-500'}`}
              />
              <span className={online ? 'text-emerald-400' : 'text-rose-400'}>
                {online === null ? 'PROBING' : online ? 'CORE ONLINE' : 'CORE DARK'}
              </span>
            </span>
            <span className="text-zinc-600">│</span>
            <span className="text-zinc-400">
              SEATS <span className="text-zinc-200">{AGENTS.length}</span>
            </span>
            <span className="text-zinc-600">│</span>
            <span className="text-zinc-400">
              MEM <span className="text-zinc-200">{archive.length + lessons.length}</span>
            </span>
            <span className="text-zinc-600">│</span>
            <span
              className={`flex items-center gap-1 ${vaultStatus === 'unlocked' ? 'text-emerald-400' : 'text-zinc-500'}`}
              title={`vault: ${vaultStatus}`}
            >
              <KeyRound className="h-3 w-3" />
              {vaultStatus === 'unlocked' ? 'VAULT OPEN' : vaultStatus === 'locked' ? 'VAULT SEALED' : 'VAULT NEW'}
            </span>
            <span className="text-zinc-600">│</span>
            <span className="text-amber-400/90">{time}</span>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={onOpenFusion}
            className="hidden border-zinc-700 bg-zinc-900/60 font-mono text-[11px] text-zinc-300 hover:border-amber-400/40 hover:text-amber-300 sm:inline-flex"
          >
            <Network className="mr-1 h-3.5 w-3.5" /> FUSION MAP
          </Button>
          <span className="hidden rounded border border-amber-400/30 bg-amber-400/10 px-1.5 py-0.5 font-mono text-[9px] tracking-widest text-amber-300/90 lg:inline">
            PIVOT v2
          </span>
          <Button
            size="sm"
            onClick={onOpenUplink}
            className="bg-amber-400 font-mono text-[11px] font-semibold text-zinc-950 hover:bg-amber-300"
          >
            <MessagesSquare className="mr-1 h-3.5 w-3.5" /> UPLINK
          </Button>
          <span
            className="sr-only"
            role="status"
          >{`System core ${online ? 'online' : 'offline'}, ${archive.length} archived missions`}</span>
          <Activity className="hidden h-4 w-4 text-zinc-600" />
          <ShieldCheck className="hidden h-4 w-4 text-zinc-600" />
        </div>
      </div>
    </header>
  )
}
