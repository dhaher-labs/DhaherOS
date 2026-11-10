"use client";

/**
 * DhaherOS — Control Plane
 * Fase 7 (per V2DhaherOS_Plan.md §13 Tahap 7 + §7 Design).
 *
 * Single-page control center. The ONLY route the user sees.
 * All control-plane calls go through the Caddy gateway via
 * `/api/...?XTransformPort=3031` (handled in ./components/dhaheros/lib.ts).
 */
import * as React from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Activity,
  Brain,
  Building2,
  CalendarClock,
  ListChecks,
  Plug,
  BookOpen,
} from "lucide-react";

import { DhaherOSProviders } from "@/components/dhaheros/providers";
import { Header } from "@/components/dhaheros/header";
import { Footer } from "@/components/dhaheros/footer";
import { TasksTab } from "@/components/dhaheros/tasks-tab";
import { ProvidersTab } from "@/components/dhaheros/providers-tab";
import { KnowledgeTab } from "@/components/dhaheros/knowledge-tab";
import { MemoryTab } from "@/components/dhaheros/memory-tab";
import { EventsTab } from "@/components/dhaheros/events-tab";
import { SchedulerTab } from "@/components/dhaheros/scheduler-tab";
import { OrgsTab } from "@/components/dhaheros/orgs-tab";

const TABS = [
  { value: "tasks", label: "Tasks", icon: ListChecks },
  { value: "providers", label: "Providers", icon: Plug },
  { value: "knowledge", label: "Knowledge", icon: BookOpen },
  { value: "memory", label: "Memory", icon: Brain },
  { value: "events", label: "Events", icon: Activity },
  { value: "scheduler", label: "Scheduler", icon: CalendarClock },
  { value: "orgs", label: "Orgs", icon: Building2 },
] as const;

export default function HomePage() {
  return (
    <DhaherOSProviders>
      <div className="flex min-h-dvh flex-col bg-background text-foreground">
        <Header />

        <main className="mx-auto w-full max-w-[1400px] flex-1 px-3 py-4 sm:px-6">
          {/* hero strip — blackhornet→DhaherOS transformation */}
          <section
            aria-label="DhaherOS transformation"
            className="mb-4 flex flex-col gap-2 rounded-xl border border-emerald-500/20 bg-gradient-to-br from-emerald-500/[0.08] via-transparent to-transparent p-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2 font-mono text-xs">
                <span className="rounded bg-zinc-500/15 px-2 py-1 text-zinc-400 line-through">
                  blackhornet
                </span>
                <span className="text-emerald-400">→</span>
                <span className="rounded bg-emerald-500/15 px-2 py-1 font-semibold text-emerald-300">
                  DhaherOS
                </span>
              </div>
              <p className="hidden text-xs text-muted-foreground sm:block">
                Control plane operational — stateless serverless, SQLite-backed.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] text-muted-foreground">
              <span className="rounded border border-border/60 bg-card/40 px-1.5 py-0.5">
                /api → :3031
              </span>
              <span className="rounded border border-border/60 bg-card/40 px-1.5 py-0.5">
                Phase 7 · §13 Tahap 7
              </span>
              <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-emerald-400">
                57 ATs PASS
              </span>
            </div>
          </section>

          <Tabs defaultValue="tasks" className="gap-3">
            <TabsList
              aria-label="Control plane sections"
              className="h-auto w-full flex-wrap justify-start gap-1 bg-card/40 p-1"
            >
              {TABS.map(({ value, label, icon: Icon }) => (
                <TabsTrigger
                  key={value}
                  value={value}
                  className="gap-1.5 px-3 py-1.5 text-xs data-[state=active]:bg-emerald-500/15 data-[state=active]:text-emerald-300 data-[state=active]:shadow-none"
                >
                  <Icon className="size-3.5" />
                  <span>{label}</span>
                </TabsTrigger>
              ))}
            </TabsList>

            <TabsContent value="tasks" className="mt-3 focus-visible:outline-none">
              <TasksTab />
            </TabsContent>
            <TabsContent value="providers" className="mt-3 focus-visible:outline-none">
              <ProvidersTab />
            </TabsContent>
            <TabsContent value="knowledge" className="mt-3 focus-visible:outline-none">
              <KnowledgeTab />
            </TabsContent>
            <TabsContent value="memory" className="mt-3 focus-visible:outline-none">
              <MemoryTab />
            </TabsContent>
            <TabsContent value="events" className="mt-3 focus-visible:outline-none">
              <EventsTab />
            </TabsContent>
            <TabsContent value="scheduler" className="mt-3 focus-visible:outline-none">
              <SchedulerTab />
            </TabsContent>
            <TabsContent value="orgs" className="mt-3 focus-visible:outline-none">
              <OrgsTab />
            </TabsContent>
          </Tabs>
        </main>

        <Footer />
      </div>
    </DhaherOSProviders>
  );
}
