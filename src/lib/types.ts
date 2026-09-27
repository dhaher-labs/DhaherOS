// ── BLACKHORNET NEXUS — Unified type system ─────────────────────────────
// Fused from: deer-flow (phase pipeline), council-of-high-intelligence
// (adversarial council), octogent (scoped context), cognee (memory
// lifecycle), atlas-gic (Darwinian weights), open-multi-agent (run journal)

export type AgentId =
  | 'commander'
  | 'scout'
  | 'analyst'
  | 'strategist'
  | 'skeptic'
  | 'moderator'
  | 'synthesizer'
  | 'evolver'

export type MissionMode = 'quick' | 'deep' | 'council'

export type PhaseId =
  | 'briefing'
  | 'recon'
  | 'analysis'
  | 'debate'
  | 'consensus'
  | 'synthesis'
  | 'review'

export type MissionStatus = 'idle' | 'running' | 'completed' | 'aborted' | 'failed'

export type ContextKey = 'plan' | 'recon' | 'analysis' | 'debate' | 'consensus' | 'report' | 'review'

export interface ReconSource {
  title: string
  url: string
  snippet: string
  host: string
}

// Scoped mission context — octogent pattern: each phase receives a scoped
// container, never raw chat sprawl. Lives in the browser (stlite principle:
// the browser IS the runtime).
export interface MissionContext {
  plan?: string
  recon?: { digest: string; sources: ReconSource[] }
  analysis?: string
  debate?: { advocate: string; skeptic: string }
  consensus?: { score: number; verdict: string; dissent: string }
  report?: string
  review?: { lessons: { text: string; evidence: string }[]; grade: number }
}

export interface FeedItem {
  id: string
  kind: 'system' | 'phase' | 'agent' | 'tool' | 'consensus' | 'error'
  agent?: AgentId
  phase?: PhaseId
  label: string
  text?: string
  detail?: string
  status?: 'running' | 'ok' | 'fail'
  ts: number
  streaming?: boolean
}

export interface MissionRecord {
  id: string
  objective: string
  mode: MissionMode
  status: 'completed' | 'aborted' | 'failed'
  startedAt: number
  finishedAt: number
  report?: string
  consensus?: { score: number; verdict: string; dissent: string }
  lessons?: { text: string; evidence: string }[]
  journal: string[] // open-multi-agent pattern: verifiable run journal
}

export interface Lesson {
  id: string
  text: string
  evidence: string
  createdAt: number
}

export interface ChatMsg {
  role: 'user' | 'assistant'
  content: string
}

// ── SSE wire protocol (server → browser) ────────────────────────────────
export type StreamEvent =
  | { t: 'phase'; phase: PhaseId; label: string }
  | { t: 'agent_start'; agent: AgentId }
  | { t: 'delta'; agent: AgentId; text: string }
  | { t: 'agent_end'; agent: AgentId }
  | { t: 'tool'; agent: AgentId; tool: string; label: string; detail?: string; status: 'running' | 'ok' | 'fail' }
  | { t: 'ctx'; key: ContextKey; value: unknown }
  | { t: 'phase_done'; phase: PhaseId; output: string }
  | { t: 'error'; message: string }

export interface PhasePayload {
  phase: PhaseId
  mode: MissionMode
  objective: string
  context: MissionContext
  lessons: string[]
  weights: Record<AgentId, number>
}
