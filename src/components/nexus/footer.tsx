export function Footer() {
  return (
    <footer className="mt-auto border-t border-zinc-800/80 bg-zinc-950/95 pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto flex w-full max-w-[1680px] flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 font-mono text-[10px] tracking-widest text-zinc-600 sm:px-6">
        <span className="text-amber-400/80">◆ BLACKHORNET NEXUS v1.0</span>
        <span>DHASHER LABS FUSION</span>
        <span aria-hidden className="hidden sm:inline">·</span>
        <span className="hidden sm:inline">ZERO-BACKEND · STATELESS SSE · VERCEL-READY</span>
        <span className="ml-auto">34 REPOS · 11 AGENTS · ONE SYSTEM</span>
      </div>
    </footer>
  )
}
