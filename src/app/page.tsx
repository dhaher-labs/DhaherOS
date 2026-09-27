'use client'

import { useState } from 'react'
import { useSyncExternalStore } from 'react'
import { Header } from '@/components/nexus/header'
import { MissionControl } from '@/components/nexus/mission-control'
import { PhaseStepper } from '@/components/nexus/phase-stepper'
import { LiveFeed } from '@/components/nexus/live-feed'
import { ArtifactPanel } from '@/components/nexus/artifact-panel'
import { AgentRoster } from '@/components/nexus/agent-roster'
import { ChannelsPanel } from '@/components/nexus/channels-panel'
import { TerminalPane } from '@/components/nexus/terminal-pane'
import { MemoryPanel } from '@/components/nexus/memory-panel'
import { FusionMapDialog } from '@/components/nexus/fusion-map-dialog'
import { DirectUplink } from '@/components/nexus/direct-uplink'
import { Footer } from '@/components/nexus/footer'

const emptySubscribe = () => () => {}

export default function Home() {
  // hydration-safe mount gate (no setState-in-effect): persisted memory (localStorage)
  // must not skew the SSR hydration pass
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false)
  const [fusionOpen, setFusionOpen] = useState(false)
  const [uplinkOpen, setUplinkOpen] = useState(false)
  if (!mounted) {
    return (
      <div className="nexus-bg flex min-h-screen flex-col items-center justify-center bg-zinc-950">
        <p className="font-mono text-xs tracking-[0.3em] text-amber-400/70">◆ BLACKHORNET NEXUS</p>
        <p className="mt-2 animate-pulse font-mono text-[10px] tracking-[0.3em] text-zinc-600">BOOTING CORE…</p>
      </div>
    )
  }

  return (
    <div className="nexus-bg flex min-h-screen flex-col bg-zinc-950 text-zinc-100">
      <Header onOpenFusion={() => setFusionOpen(true)} onOpenUplink={() => setUplinkOpen(true)} />

      <main className="mx-auto grid w-full max-w-[1680px] flex-1 grid-cols-1 gap-4 px-3 py-4 sm:px-6 lg:grid-cols-[300px_minmax(0,1fr)_340px]">
        {/* left column — roster + channels */}
        <div className="order-2 flex flex-col gap-4 lg:order-1">
          <AgentRoster />
          <ChannelsPanel />
        </div>

        {/* center column — mission pipeline */}
        <div className="order-1 flex min-w-0 flex-col gap-4 lg:order-2">
          <MissionControl />
          <PhaseStepper />
          <LiveFeed />
          <TerminalPane />
          <ArtifactPanel />
        </div>

        {/* right column — memory */}
        <div className="order-3">
          <MemoryPanel />
        </div>
      </main>

      <Footer />

      <FusionMapDialog open={fusionOpen} onOpenChange={setFusionOpen} />
      <DirectUplink open={uplinkOpen} onOpenChange={setUplinkOpen} />
    </div>
  )
}
