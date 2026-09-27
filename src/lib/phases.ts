import type { MissionMode, PhaseId, AgentId } from './types'

// ── BLACKHORNET NEXUS — Phase Machine v2 ────────────────────────────────
// deer-flow pipeline × council-of-high-intelligence protocol × looperators
// loop semantics × mue-x self-code organs. The machine runs CLIENT-SIDE
// (stlite principle: browser is the runtime); the server only streams
// stateless phase executions. 'sandbox' executes fully in the browser.

export interface PhaseDef {
  id: PhaseId
  label: string
  agent: AgentId
  desc: string
}

export const PHASES: Record<PhaseId, PhaseDef> = {
  briefing: {
    id: 'briefing',
    label: 'BRIEFING',
    agent: 'commander',
    desc: 'Mission decomposition & operational plan',
  },
  recon: {
    id: 'recon',
    label: 'RECON',
    agent: 'scout',
    desc: 'Live web intelligence: search → read → digest',
  },
  analysis: {
    id: 'analysis',
    label: 'ANALYSIS',
    agent: 'analyst',
    desc: 'Signal extraction, opportunities & threats',
  },
  debate: {
    id: 'debate',
    label: 'DEBATE',
    agent: 'strategist',
    desc: 'Adversarial council: advocate vs skeptic vs CTO vs CFO',
  },
  consensus: {
    id: 'consensus',
    label: 'CONSENSUS',
    agent: 'moderator',
    desc: 'Verdict scoring with preserved dissent',
  },
  synthesis: {
    id: 'synthesis',
    label: 'SYNTHESIS',
    agent: 'synthesizer',
    desc: 'Final mission report assembly',
  },
  review: {
    id: 'review',
    label: 'EVOLUTION',
    agent: 'evolver',
    desc: 'After-action lessons → Darwinian ledger',
  },
  forge: {
    id: 'forge',
    label: 'FORGE',
    agent: 'architect',
    desc: 'Self-code organ synthesis for the mission',
  },
  sandbox: {
    id: 'sandbox',
    label: 'SANDBOX',
    agent: 'architect',
    desc: 'Browser-native execution — own device, own body',
  },
  evaluate: {
    id: 'evaluate',
    label: 'EVALUATE',
    agent: 'evolver',
    desc: 'Grade the organ; retry with fix if weak',
  },
}

export const MODE_PHASES: Record<MissionMode, PhaseId[]> = {
  quick: ['briefing', 'synthesis'],
  deep: ['briefing', 'recon', 'analysis', 'synthesis'],
  council: ['briefing', 'recon', 'analysis', 'debate', 'consensus', 'synthesis', 'review'],
  build: ['briefing', 'forge', 'sandbox', 'evaluate', 'synthesis', 'review'],
}

export interface ModeInfo {
  id: MissionMode
  name: string
  tagline: string
  calls: string
}

export const MODE_INFO: ModeInfo[] = [
  {
    id: 'quick',
    name: 'QUICK STRIKE',
    tagline: 'Plan → Report. Fastest blade in the hive.',
    calls: '2 LLM calls',
  },
  {
    id: 'deep',
    name: 'DEEP RECON',
    tagline: 'Plan → live web recon → analysis → report.',
    calls: '5+ calls + web',
  },
  {
    id: 'council',
    name: 'FULL COUNCIL',
    tagline: 'Adversarial council with CTO/CFO seats, consensus & evolution.',
    calls: '9+ calls + web',
  },
  {
    id: 'build',
    name: 'SELF-BUILD',
    tagline: 'Forge code organs, run them in your own sandbox, evolve them.',
    calls: '6-9 calls + sandbox',
  },
]
