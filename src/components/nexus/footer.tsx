export function Footer() {
  return (
    <footer className="mt-auto border-t border-zinc-800/80 bg-zinc-950/95 pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto flex w-full max-w-[1680px] flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 font-mono text-[10px] tracking-widest text-zinc-600 sm:px-6">
        <span className="text-amber-400/80">◆ DHAHER-OS CONTROL PLANE v2.0</span>
        <span>BLACKHORNET NEXUS RUNTIME</span>
        <span aria-hidden className="hidden sm:inline">·</span>
        <span className="hidden sm:inline">PLAN v1.5 · DL-37 PIVOT · 2026-11-06</span>
        <span className="ml-auto">595 ROLES · 27 DIVISI · 11 SEATS · ONE SYSTEM</span>
      </div>
    </footer>
  )
}
