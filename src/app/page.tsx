'use client'

import { useEffect, useState } from 'react'
import { useSyncExternalStore } from 'react'
import { Header } from '@/components/nexus/header'
import { DirectionPanel } from '@/components/nexus/direction-panel'
import { MissionControl } from '@/components/nexus/mission-control'
import { ControlPlanePanel } from '@/components/nexus/control-plane-panel'
import { PhaseStepper } from '@/components/nexus/phase-stepper'
import { LiveFeed } from '@/components/nexus/live-feed'
import { ArtifactPanel } from '@/components/nexus/artifact-panel'
import { AgentRoster } from '@/components/nexus/agent-roster'
import { RoleRegistryPanel } from '@/components/nexus/role-registry-panel'
import { ChannelsPanel } from '@/components/nexus/channels-panel'
import { SentinelPanel } from '@/components/nexus/sentinel-panel'
import { VaultPanel } from '@/components/nexus/vault-panel'
import { TerminalPane } from '@/components/nexus/terminal-pane'
import { MemoryPanel } from '@/components/nexus/memory-panel'
import { FusionMapDialog } from '@/components/nexus/fusion-map-dialog'
import { DirectUplink } from '@/components/nexus/direct-uplink'
import { Footer } from '@/components/nexus/footer'
import { bootSentinel } from '@/lib/sentinel'

const emptySubscribe = () => () => {}

export default function Home() {
  // hydration-safe mount gate (no setState-in-effect): persisted memory (localStorage)
  // must not skew the SSR hydration pass
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false)
  const [fusionOpen, setFusionOpen] = useState(false)
  const [uplinkOpen, setUplinkOpen] = useState(false)

  // immortal daemon — boots once, idempotent inside
  useEffect(() => {
    bootSentinel()
  }, [])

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
        {/* left column — roster + channels + sentinel */}
        <div className="order-2 flex flex-col gap-4 lg:order-1">
          <AgentRoster />
          <ChannelsPanel />
          <SentinelPanel />
        </div>

        {/* center column — direction + mission pipeline */}
        <div className="order-1 flex min-w-0 flex-col gap-4 lg:order-2">
          <DirectionPanel />
          <MissionControl />
          <ControlPlanePanel />
          <PhaseStepper />
          <LiveFeed />
          <TerminalPane />
          <ArtifactPanel />
        </div>

        {/* right column — role registry + vault + memory */}
        <div className="order-3 flex flex-col gap-4">
          <RoleRegistryPanel />
          <VaultPanel />
          <MemoryPanel />
        </div>
      </main>

      <Footer />

      <FusionMapDialog open={fusionOpen} onOpenChange={setFusionOpen} />
      <DirectUplink open={uplinkOpen} onOpenChange={setUplinkOpen} />
    </div>
  )
}
