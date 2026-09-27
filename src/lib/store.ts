'use client'

import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import type {
  AgentId,
  FeedItem,
  Lesson,
  MissionContext,
  MissionMode,
  MissionRecord,
  MissionStatus,
  PhaseId,
} from './types'
import { DEFAULT_WEIGHTS } from './agents'

// ── BLACKHORNET NEXUS — State Core ──────────────────────────────────────
// cognee memory lifecycle over localStorage: remember (archive+lessons),
// recall (panels), improve (lesson injection), forget (delete actions).
// No database server — the browser IS the memory substrate (stlite law).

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
  weights: Record<AgentId, number>
  settings: { mode: MissionMode; lessonsEnabled: boolean }

  // ── runtime (ephemeral) ──
  mission: RuntimeMission | null
  feed: FeedItem[]

  // ── settings / memory actions ──
  setSettings: (patch: Partial<{ mode: MissionMode; lessonsEnabled: boolean }>) => void
  bumpWeight: (agent: AgentId, delta: number) => void
  addLessons: (items: { text: string; evidence: string }[]) => void
  forgetLesson: (id: string) => void
  deleteMission: (id: string) => void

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
      weights: { ...DEFAULT_WEIGHTS },
      settings: { mode: 'council', lessonsEnabled: true },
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
      name: 'blackhornet-nexus-v1',
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({
        archive: s.archive,
        lessons: s.lessons,
        weights: s.weights,
        settings: s.settings,
      }),
    },
  ),
)
