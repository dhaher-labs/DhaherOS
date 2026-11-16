'use client'

import { ExternalLink, Layers, HardDrive, MonitorSmartphone } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { FUSION, FUSION_GROUPS, GROUP_ACCENT } from '@/lib/fusion-map'

interface FusionMapDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

function repoUrl(repo: string): string {
  return repo === 'Dhaher-Labs/BlackHornet'
    ? 'https://codeberg.org/Dhaher-Labs/BlackHornet'
    : `https://github.com/${repo}`
}

export function FusionMapDialog({ open, onOpenChange }: FusionMapDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="dialog-safe flex flex-col border-zinc-800 bg-zinc-950 p-4 text-zinc-100 sm:max-w-3xl sm:p-5">
        <DialogHeader>
          <DialogTitle className="pr-8 font-mono text-sm font-bold tracking-[0.2em] text-amber-400">
            FUSION MAP — 34 REPOS → ONE SYSTEM
          </DialogTitle>
          <DialogDescription className="pr-6 text-[11.5px] text-zinc-500">
            Setiap repo dari direktif dipetakan ke modul aktif di sistem ini. Klik untuk verifikasi sumber.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-2 rounded-lg border border-amber-400/25 bg-amber-400/5 p-3 sm:grid-cols-3">
          <div className="flex items-start gap-2">
            <MonitorSmartphone className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <p className="text-[10.5px] leading-snug text-zinc-400">
              <span className="font-mono font-bold text-amber-300">STLITE LAW</span> — browser adalah runtime: state
              machine misi berjalan di client, bukan di server.
            </p>
          </div>
          <div className="flex items-start gap-2">
            <Layers className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <p className="text-[10.5px] leading-snug text-zinc-400">
              <span className="font-mono font-bold text-amber-300">STATELESS CORE</span> — 1 request = 1 fase di
              /api/phase. Server tidak menyimpan state → Vercel serverless murni.
            </p>
          </div>
          <div className="flex items-start gap-2">
            <HardDrive className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <p className="text-[10.5px] leading-snug text-zinc-400">
              <span className="font-mono font-bold text-amber-300">LOCAL MEMORY</span> — arsip, lessons, dan weights
              hidup di localStorage (siklus cognee: remember/recall/improve/forget).
            </p>
          </div>
        </div>

        <div className="nexus-scroll -mx-1 min-h-0 flex-1 overflow-y-auto px-1">
          {FUSION_GROUPS.map((g) => {
            const entries = FUSION.filter((f) => f.group === g)
            return (
              <div key={g} className="mb-4">
                <h3 className="mb-1.5 flex items-center gap-2">
                  <span className={`rounded border px-2 py-0.5 font-mono text-[10px] font-bold tracking-widest ${GROUP_ACCENT[g]}`}>
                    {g}
                  </span>
                  <span className="font-mono text-[10px] text-zinc-600">{entries.length} repos</span>
                </h3>
                <div className="grid gap-1.5 sm:grid-cols-2">
                  {entries.map((f) => (
                    <a
                      key={f.repo}
                      href={repoUrl(f.repo)}
                      target="_blank"
                      rel="noreferrer"
                      className="group rounded-lg border border-zinc-800/80 bg-zinc-900/40 px-2.5 py-2 transition-colors hover:border-zinc-600 hover:bg-zinc-900"
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-[12px] font-semibold text-zinc-200 group-hover:text-amber-300">
                          {f.name}
                        </span>
                        <ExternalLink className="ml-auto h-3 w-3 shrink-0 text-zinc-700 group-hover:text-zinc-500" />
                      </div>
                      <p className="truncate font-mono text-[9.5px] text-zinc-600">{f.repo}</p>
                      <p className="mt-1 text-[10.5px] font-medium text-zinc-400">{f.module}</p>
                      <p className="mt-0.5 text-[10px] leading-snug text-zinc-600">{f.pattern}</p>
                    </a>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      </DialogContent>
    </Dialog>
  )
}
