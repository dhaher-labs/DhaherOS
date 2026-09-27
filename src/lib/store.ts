'use client'

import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import type {
  AgentId,
  ChannelHealth,
  CrashEntry,
  Directive,
  FeedItem,
  Lesson,
  LLMChannel,
  MissionContext,
  MissionMode,
  MissionRecord,
  MissionStatus,
  OrganRecord,
  PhaseId,
  SentinelState,
} from './types'
import { DEFAULT_WEIGHTS } from './agents'

// ── BLACKHORNET NEXUS — State Core v2 ───────────────────────────────────
// cognee memory lifecycle over localStorage: remember (archive+lessons+
// genome), recall (panels), improve (lesson injection), forget (delete).
// Channels (OmniRoute fusion) + health ledger persist too. No database
// server — the browser IS the memory substrate (stlite law).

export const DEFAULT_CHANNELS: LLMChannel[] = [
  { id: 'zai-core', kind: 'zai', label: 'Z-AI CORE', enabled: true, locked: true },
]

export interface RuntimeMission {
  id: string
  objective: string
  mode: MissionMode
  status: MissionStatus
  phaseIndex: number
  currentPhase: PhaseId | null
  context: MissionContext
  consensus: { score: number; verdict: string; dissent: string } | null
  startedAt: number
  finishedAt: number | null
}

interface NexusStore {
  // ── persisted (memory) ──
  archive: MissionRecord[]
  lessons: Lesson[]
  genome: OrganRecord[]
  weights: Record<AgentId, number>
  channels: LLMChannel[]
  channelHealth: Record<string, ChannelHealth>
  settings: { mode: MissionMode; lessonsEnabled: boolean }
  sentinel: SentinelState

  // ── runtime (ephemeral) ──
  mission: RuntimeMission | null
  feed: FeedItem[]

  // ── settings / memory actions ──
  setSettings: (patch: Partial<{ mode: MissionMode; lessonsEnabled: boolean }>) => void
  bumpWeight: (agent: AgentId, delta: number) => void
  addLessons: (items: { text: string; evidence: string }[]) => void
  forgetLesson: (id: string) => void
  deleteMission: (id: string) => void
  addOrgan: (organ: OrganRecord) => void
  removeOrgan: (id: string) => void

  // ── channel actions ──
  addChannel: (ch: LLMChannel) => void
  updateChannel: (id: string, patch: Partial<LLMChannel>) => void
  removeChannel: (id: string) => void
  recordChannelHealth: (id: string, status: 'ok' | 'fail', error?: string) => void

  // ── sentinel daemon actions ──
  setSentinelCfg: (patch: Partial<Pick<SentinelState, 'enabled' | 'autoRestart'>>) => void
  recordCrash: (entry: CrashEntry) => void
  recordStall: () => void
  recordRestart: () => void
  noteMissionDone: () => void
  recordSelfPrompt: () => void
  recordSymbiosis: () => void
  addDirectives: (items: { text: string; evidence: string; origin: Directive['origin'] }[]) => void
  removeDirective: (id: string) => void
  clearDirectives: () => void

  // ── runtime actions ──
  beginMission: (objective: string, mode: MissionMode, id: string) => void
  setPhase: (index: number, phase: PhaseId) => void
  patchContext: (patch: Partial<MissionContext>) => void
  endMission: (
    status: 'completed' | 'aborted' | 'failed',
    journal: string[],
    extra?: { report?: string; consensus?: RuntimeMission['consensus']; lessons?: { text: string; evidence: string }[] },
  ) => void
  pushFeed: (item: FeedItem) => void
  updateFeed: (id: string, patch: Partial<FeedItem>) => void
  clearFeed: () => void
}

export const useNexus = create<NexusStore>()(
  persist(
    (set, get) => ({
      archive: [],
      lessons: [],
      genome: [],
      weights: { ...DEFAULT_WEIGHTS },
      channels: DEFAULT_CHANNELS,
      channelHealth: {},
      settings: { mode: 'council', lessonsEnabled: true },
      sentinel: {
        enabled: true,
        autoRestart: true,
        stalls: 0,
        restarts: 0,
        selfPrompts: 0,
        symbiosisLaps: 0,
        missionsSincePrompt: 0,
        lastSelfPrompt: null,
        lastSymbiosis: null,
        directives: [],
        crashLog: [],
      },
      mission: null,
      feed: [],

      setSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),

      bumpWeight: (agent, delta) =>
        set((s) => {
          const next = Math.min(2.5, Math.max(0.5, (s.weights[agent] ?? 1) + delta))
          return { weights: { ...s.weights, [agent]: Math.round(next * 100) / 100 } }
        }),

      addLessons: (items) =>
        set((s) => {
          const existing = new Set(s.lessons.map((l) => l.text.toLowerCase()))
          const fresh: Lesson[] = items
            .filter((l) => l.text && !existing.has(l.text.toLowerCase()))
            .map((l) => ({ id: crypto.randomUUID(), text: l.text, evidence: l.evidence, createdAt: Date.now() }))
          return { lessons: [...fresh, ...s.lessons].slice(0, 60) }
        }),

      forgetLesson: (id) => set((s) => ({ lessons: s.lessons.filter((l) => l.id !== id) })),

      deleteMission: (id) => set((s) => ({ archive: s.archive.filter((m) => m.id !== id) })),

      addOrgan: (organ) => set((s) => ({ genome: [organ, ...s.genome].slice(0, 40) })),

      removeOrgan: (id) => set((s) => ({ genome: s.genome.filter((o) => o.id !== id) })),

      addChannel: (ch) => set((s) => ({ channels: [...s.channels, ch] })),

      updateChannel: (id, patch) =>
        set((s) => ({ channels: s.channels.map((c) => (c.id === id ? { ...c, ...patch } : c)) })),

      removeChannel: (id) =>
        set((s) => ({
          channels: s.channels.filter((c) => c.id !== id || c.locked),
          channelHealth: Object.fromEntries(Object.entries(s.channelHealth).filter(([k]) => k !== id)),
        })),

      recordChannelHealth: (id, status, error) =>
        set((s) => {
          const h = s.channelHealth[id] ?? { ok: 0, fail: 0, lastStatus: 'unused' as const }
          return {
            channelHealth: {
              ...s.channelHealth,
              [id]: {
                ok: h.ok + (status === 'ok' ? 1 : 0),
                fail: h.fail + (status === 'fail' ? 1 : 0),
                lastStatus: status,
                lastError: error,
                lastUsed: Date.now(),
              },
            },
          }
        }),

      // ── sentinel daemon ──
      setSentinelCfg: (patch) => set((s) => ({ sentinel: { ...s.sentinel, ...patch } })),

      recordCrash: (entry) =>
        set((s) => ({
          sentinel: { ...s.sentinel, crashLog: [entry, ...s.sentinel.crashLog].slice(0, 12) },
        })),

      recordStall: () => set((s) => ({ sentinel: { ...s.sentinel, stalls: s.sentinel.stalls + 1 } })),

      recordRestart: () => set((s) => ({ sentinel: { ...s.sentinel, restarts: s.sentinel.restarts + 1 } })),

      noteMissionDone: () =>
        set((s) => ({
          sentinel: { ...s.sentinel, missionsSincePrompt: s.sentinel.missionsSincePrompt + 1 },
        })),

      recordSelfPrompt: () =>
        set((s) => ({
          sentinel: {
            ...s.sentinel,
            selfPrompts: s.sentinel.selfPrompts + 1,
            missionsSincePrompt: 0,
            lastSelfPrompt: Date.now(),
          },
        })),

      recordSymbiosis: () =>
        set((s) => ({
          sentinel: { ...s.sentinel, symbiosisLaps: s.sentinel.symbiosisLaps + 1, lastSymbiosis: Date.now() },
        })),

      addDirectives: (items) =>
        set((s) => {
          const existing = new Set(s.sentinel.directives.map((d) => d.text.toLowerCase()))
          const fresh: Directive[] = items
            .filter((d) => d.text && d.text.length > 8 && !existing.has(d.text.toLowerCase()))
            .map((d) => ({ id: crypto.randomUUID(), text: d.text, evidence: d.evidence, origin: d.origin, createdAt: Date.now() }))
          if (fresh.length === 0) return {}
          return { sentinel: { ...s.sentinel, directives: [...fresh, ...s.sentinel.directives].slice(0, 24) } }
        }),

      removeDirective: (id) =>
        set((s) => ({ sentinel: { ...s.sentinel, directives: s.sentinel.directives.filter((d) => d.id !== id) } })),

      clearDirectives: () => set((s) => ({ sentinel: { ...s.sentinel, directives: [] } })),

      beginMission: (objective, mode, id) =>
        set(() => ({
          mission: {
            id,
            objective,
            mode,
            status: 'running',
            phaseIndex: 0,
            currentPhase: null,
            context: {},
            consensus: null,
            startedAt: Date.now(),
            finishedAt: null,
          },
        })),

      setPhase: (index, phase) =>
        set((s) => (s.mission ? { mission: { ...s.mission, phaseIndex: index, currentPhase: phase } } : {})),

      patchContext: (patch) =>
        set((s) => (s.mission ? { mission: { ...s.mission, context: { ...s.mission.context, ...patch } } } : {})),

      endMission: (status, journal, extra) =>
        set((s) => {
          if (!s.mission) return {}
          const mission: RuntimeMission = {
            ...s.mission,
            status,
            currentPhase: null,
            finishedAt: Date.now(),
            consensus: extra?.consensus ?? s.mission.consensus,
            context: extra?.report ? { ...s.mission.context, report: extra.report } : s.mission.context,
          }
          const record: MissionRecord = {
            id: mission.id,
            objective: mission.objective,
            mode: mission.mode,
            status,
            startedAt: mission.startedAt,
            finishedAt: mission.finishedAt ?? Date.now(),
            report: extra?.report,
            consensus: extra?.consensus,
            lessons: extra?.lessons,
            journal,
          }
          return {
            mission,
            archive: [record, ...s.archive].slice(0, 80),
          }
        }),

      pushFeed: (item) => set((s) => ({ feed: [...s.feed, item].slice(-400) })),

      updateFeed: (id, patch) =>
        set((s) => ({ feed: s.feed.map((f) => (f.id === id ? { ...f, ...patch } : f)) })),

      clearFeed: () => set(() => ({ feed: [] })),
    }),
    {
      name: 'blackhornet-nexus-v2',
      version: 2,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({
        archive: s.archive,
        lessons: s.lessons,
        genome: s.genome,
        weights: s.weights,
        channels: s.channels,
        channelHealth: s.channelHealth,
        settings: s.settings,
        sentinel: s.sentinel,
      }),
    },
  ),
)
