// ── BLACKHORNET NEXUS — Unified type system v2 ──────────────────────────
// Fused from: deer-flow (pipeline), council-of-high-intelligence (council),
// octogent (scoped context), cognee (memory lifecycle), atlas-gic (weights),
// OmniRoute (channel router), mue-x + a-evolve (self-code organs),
// openfang (agent OS / own terminal), AI-MultiColony-Ecosystem (colony seats)

export type AgentId =
  | 'commander'
  | 'scout'
  | 'analyst'
  | 'strategist'
  | 'skeptic'
  | 'cto'
  | 'cfo'
  | 'moderator'
  | 'synthesizer'
  | 'evolver'
  | 'architect'

export type MissionMode = 'quick' | 'deep' | 'council' | 'build'

export type PhaseId =
  | 'briefing'
  | 'recon'
  | 'analysis'
  | 'debate'
  | 'consensus'
  | 'synthesis'
  | 'review'
  | 'forge'
  | 'sandbox'
  | 'evaluate'

export type MissionStatus = 'idle' | 'running' | 'completed' | 'aborted' | 'failed'

export type ContextKey =
  | 'plan'
  | 'recon'
  | 'analysis'
  | 'debate'
  | 'consensus'
  | 'report'
  | 'review'
  | 'forge'
  | 'sandbox'
  | 'evaluate'

// ── LLM channels (OmniRoute fusion — BYOK, stored browser-side) ─────────
export type ChannelKind = 'zai' | 'openai' | 'anthropic'

export interface LLMChannel {
  id: string
  kind: ChannelKind
  label: string
  baseUrl?: string
  apiKey?: string
  model?: string
  enabled: boolean
  locked?: boolean
}

export interface ChannelHealth {
  ok: number
  fail: number
  lastStatus: 'ok' | 'fail' | 'unused'
  lastError?: string
  lastUsed?: number
}

export interface ReconSource {
  title: string
  url: string
  snippet: string
  host: string
}

export interface OrganSpec {
  name: string
  purpose: string
  code: string
  expect: string
}

export interface SandboxResult {
  ok: boolean
  logs: string[]
  result?: string
  error?: string
  ms: number
}

// Scoped mission context — octogent pattern: each phase receives a scoped
// container, never raw chat sprawl. Lives in the browser (stlite principle:
// the browser IS the runtime).
export interface MissionContext {
  plan?: string
  recon?: { digest: string; sources: ReconSource[] }
  analysis?: string
  debate?: { advocate: string; skeptic: string; cto?: string; cfo?: string }
  consensus?: { score: number; verdict: string; dissent: string }
  report?: string
  review?: { lessons: { text: string; evidence: string }[]; grade: number }
  forge?: OrganSpec
  sandbox?: SandboxResult
  evaluate?: { grade: number; verdict: string; retry: boolean; fixHint?: string }
}

export interface FeedItem {
  id: string
  kind: 'system' | 'phase' | 'agent' | 'tool' | 'channel' | 'consensus' | 'error'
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

export interface OrganRecord {
  id: string
  name: string
  purpose: string
  code: string
  expect: string
  grade: number
  sandboxOk: boolean
  createdAt: number
}

export interface ChatMsg {
  role: 'user' | 'assistant'
  content: string
}

// ── SENTINEL daemon (watchdog / self-watch / self-prompt / symbiosis) ───
// BlackHornet immortal-daemon lineage: the system watches itself, restarts
// itself, and rewrites its own operating directives — nonstop.
export interface Directive {
  id: string
  text: string
  evidence: string
  origin: 'self-prompt' | 'symbiosis' | 'operator'
  createdAt: number
}

export interface CrashEntry {
  id: string
  objective: string
  mode: MissionMode
  reason: string
  at: number
  restarted: boolean
}

export interface SentinelConfig {
  enabled: boolean
  autoRestart: boolean
}

export interface SentinelState {
  enabled: boolean
  autoRestart: boolean
  stalls: number
  restarts: number
  selfPrompts: number
  symbiosisLaps: number
  missionsSincePrompt: number
  lastSelfPrompt: number | null
  lastSymbiosis: number | null
  directives: Directive[]
  crashLog: CrashEntry[]
}

// ── VAULT — zero-knowledge private-key + capital store (browser-only) ───
export type VaultKind = 'private_key' | 'seed_phrase' | 'api_key' | 'wallet' | 'note'

export interface VaultEntry {
  id: string
  kind: VaultKind
  label: string
  address?: string
  network?: string
  value: string
  capitalUsd: number
  watchOnly: boolean
  createdAt: number
}

export interface VaultEnvelope {
  v: 1
  salt: string
  iv: string
  ct: string
  createdAt: number
  hint?: string
  entries: number
}

// ── SSE wire protocol (server → browser) ────────────────────────────────
export type StreamEvent =
  | { t: 'phase'; phase: PhaseId; label: string }
  | { t: 'agent_start'; agent: AgentId }
  | { t: 'delta'; agent: AgentId; text: string }
  | { t: 'agent_end'; agent: AgentId }
  | { t: 'tool'; agent: AgentId; tool: string; label: string; detail?: string; status: 'running' | 'ok' | 'fail' }
  | { t: 'channel'; id: string; label: string; status: 'ok' | 'fail'; detail?: string }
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
  channels?: LLMChannel[]
}
