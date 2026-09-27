import type { MissionMode, PhaseId, AgentId } from './types'

// ── BLACKHORNET NEXUS — Phase Machine ───────────────────────────────────
// deer-flow pipeline × council-of-high-intelligence protocol × looperators
// loop semantics. The machine runs CLIENT-SIDE (stlite principle: browser
// is the runtime); the server only streams stateless phase executions.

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
    desc: 'Adversarial council: advocate vs. skeptic',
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
}

export const MODE_PHASES: Record<MissionMode, PhaseId[]> = {
  quick: ['briefing', 'synthesis'],
  deep: ['briefing', 'recon', 'analysis', 'synthesis'],
  council: ['briefing', 'recon', 'analysis', 'debate', 'consensus', 'synthesis', 'review'],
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
    tagline: 'Adversarial council deliberation with consensus scoring & evolution.',
    calls: '9+ calls + web',
  },
]
