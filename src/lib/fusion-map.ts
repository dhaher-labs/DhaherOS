// ── BLACKHORNET NEXUS — Fusion Map ──────────────────────────────────────
// Every repo from the directive, mapped to the module it powers.
// "jadikan satu" — one system, every pattern accounted for.

export type FusionGroup =
  | 'KERNEL'
  | 'COUNCIL'
  | 'MEMORY'
  | 'EVOLUTION'
  | 'TOOLS'
  | 'INTERFACE'
  | 'GOVERNANCE'

export interface FusionEntry {
  repo: string
  name: string
  group: FusionGroup
  module: string
  pattern: string
}

export const FUSION: FusionEntry[] = [
  {
    repo: 'Dhaher-Labs/BlackHornet',
    name: 'BlackHornet',
    group: 'KERNEL',
    module: 'System identity & swarm discipline',
    pattern: 'Stigmergic shared mission blackboard + propose→approve→apply gating for self-edits',
  },
  {
    repo: 'bytedance/deer-flow',
    name: 'DeerFlow',
    group: 'KERNEL',
    module: 'Phase pipeline',
    pattern: 'Lead-agent → specialist decomposition with context compaction',
  },
  {
    repo: 'ObservedObserver/looperators',
    name: 'looperators',
    group: 'KERNEL',
    module: 'Loop semantics',
    pattern: 'Executable edges: output flows down, verdicts flow back, stopping conditions declared',
  },
  {
    repo: 'mervinpraison/PraisonAI',
    name: 'PraisonAI',
    group: 'KERNEL',
    module: 'Workflow vocabulary',
    pattern: 'Declarative route / parallel / loop / repeat — mode selector = workflow DSL',
  },
  {
    repo: 'hesamsheikh/octogent',
    name: 'Octogent',
    group: 'KERNEL',
    module: 'Scoped context containers',
    pattern: 'Each phase gets a scoped container (plan/recon/analysis), never chat sprawl',
  },
  {
    repo: 'stablyai/orca',
    name: 'Orca',
    group: 'KERNEL',
    module: 'Fan-out compare',
    pattern: 'Parallel candidate generation, compare-and-merge-the-winner',
  },
  {
    repo: 'mattpocock/skills',
    name: 'skills',
    group: 'KERNEL',
    module: 'Skill chips',
    pattern: 'Small composable skill units pinned per agent',
  },
  {
    repo: '0xnyk/council-of-high-intelligence',
    name: 'Council of HI',
    group: 'COUNCIL',
    module: 'Adversarial council protocol',
    pattern: 'Independent analysis → forced cross-examination → FACT/INFERENCE labels → preserved dissent',
  },
  {
    repo: 'maxmiksa/auto-company',
    name: 'auto-company',
    group: 'COUNCIL',
    module: 'Expert seat lineup',
    pattern: 'Named expert personas deliberating each cycle, consensus.md as shared memory',
  },
  {
    repo: '666ghj/MiroFish',
    name: 'MiroFish',
    group: 'COUNCIL',
    module: 'Multi-perspective simulation',
    pattern: 'Seed → parallel world → simulate → interrogate the agents afterwards',
  },
  {
    repo: 'MiroShark/MiroShark',
    name: 'MiroShark',
    group: 'COUNCIL',
    module: 'Grounded personas',
    pattern: 'Agents grounded in cited real data, not roleplay',
  },
  {
    repo: 'topoteretes/cognee',
    name: 'cognee',
    group: 'MEMORY',
    module: 'Memory lifecycle',
    pattern: 'remember / recall / improve / forget + session distillation into permanent lessons',
  },
  {
    repo: '1Panel-dev/maxkb',
    name: 'MaxKB',
    group: 'MEMORY',
    module: 'Knowledge panel',
    pattern: 'Ingest → chunk → retrieve RAG shape, replicated browser-side over localStorage',
  },
  {
    repo: 'danielmiessler/LifeOS',
    name: 'LifeOS',
    group: 'MEMORY',
    module: 'Operator profile',
    pattern: 'Persistent user-context layer; intent → workflow routing',
  },
  {
    repo: 'repowise-dev/repowise',
    name: 'RepoWise',
    group: 'MEMORY',
    module: 'Evidence index',
    pattern: 'One evidence index powering every surface; answers carry citations',
  },
  {
    repo: 'chrisworsey55/atlas-gic',
    name: 'ATLAS-GIC',
    group: 'EVOLUTION',
    module: 'Darwinian ledger',
    pattern: 'Outcome-scored agent weights; prompts are the weights',
  },
  {
    repo: 'A-EVO-Lab/a-evolve',
    name: 'a-evolve',
    group: 'EVOLUTION',
    module: 'Trace distillation',
    pattern: 'Execution traces compiled into promoted skill/lesson artifacts with gates',
  },
  {
    repo: 'nousresearch/hermes-agent',
    name: 'hermes-agent',
    group: 'EVOLUTION',
    module: 'Self-improvement loop',
    pattern: 'Skills created from experience, refined in use, recalled across sessions',
  },
  {
    repo: 'microsoft/rd-agent',
    name: 'RD-Agent',
    group: 'EVOLUTION',
    module: 'Evaluate → accumulate',
    pattern: 'Research → implement → evaluate → keep/reject into an experience library',
  },
  {
    repo: 'KorroAi/mue-x',
    name: 'mue-x',
    group: 'EVOLUTION',
    module: 'Autonomic drives',
    pattern: 'Self-rewriting agent: 6 AST mutation strategies + autonomic drives under pressure',
  },
  {
    repo: 'PrimeIntellect-ai/prime-agent',
    name: 'prime-agent',
    group: 'EVOLUTION',
    module: 'Evidence-backed refinement',
    pattern: 'Small evidence-cited updates to durable state with rollback snapshots',
  },
  {
    repo: 'Panniantong/agent-reach',
    name: 'agent-reach',
    group: 'TOOLS',
    module: 'Recon router',
    pattern: 'Per-capability preferred + fallback chains with silent failover',
  },
  {
    repo: 'saifyxpro/HeadlessX',
    name: 'HeadlessX',
    group: 'TOOLS',
    module: 'Page operator',
    pattern: 'Verb-oriented read/extract endpoints behind one tool surface',
  },
  {
    repo: 'citrolabs/ego-lite',
    name: 'ego-lite',
    group: 'TOOLS',
    module: 'Structured page I/O',
    pattern: 'Pages rendered as structured text snapshots — low-token agent I/O',
  },
  {
    repo: 'directvt/vtm',
    name: 'vtm',
    group: 'INTERFACE',
    module: 'Command-center shell',
    pattern: 'Tiling multiplexer aesthetic — nested live panes over workloads',
  },
  {
    repo: 'crynta/terax-ai',
    name: 'Terax',
    group: 'INTERFACE',
    module: 'Terminal feed',
    pattern: 'Block-based terminal stream + project-memory file convention',
  },
  {
    repo: 'whitphx/stlite',
    name: 'stlite',
    group: 'INTERFACE',
    module: 'Zero-backend runtime',
    pattern: 'Runtime-as-static-assets; the browser IS the app server — our deployment law',
  },
  {
    repo: 'open-multi-agent/open-multi-agent',
    name: 'open-multi-agent',
    group: 'GOVERNANCE',
    module: 'Run journal',
    pattern: 'Verifiable run records + durable suspend/resume checkpoints',
  },
  {
    repo: 'ianalloway/solvent-agent',
    name: 'solvent-agent',
    group: 'GOVERNANCE',
    module: 'Cost gating',
    pattern: 'Every job budget-gated before execution; ledger as decision substrate',
  },
  {
    repo: 'our-ark/enoch',
    name: 'enoch',
    group: 'GOVERNANCE',
    module: 'Identity boundary',
    pattern: 'Identity / memory / body separation — survives runtime replacement',
  },
  {
    repo: 'elder-plinius/T3MP3ST',
    name: 'T3MP3ST',
    group: 'GOVERNANCE',
    module: 'Verify-claims discipline',
    pattern: 'Kill-chain pipelines + reproducibility verification of every claim',
  },
  {
    repo: 'diegosouzapw/OmniRoute',
    name: 'OmniRoute',
    group: 'KERNEL',
    module: 'LLM channel router',
    pattern: 'Never stop: one endpoint across 359 providers — dead/limited channels failover automatically',
  },
  {
    repo: 'mulkymalikuldhrs/AI-MultiColony-Ecosystem',
    name: 'AI-MultiColony',
    group: 'COUNCIL',
    module: 'Colony seats',
    pattern: 'Multi-agent colony simulation — multiple specialized seats deliberate as one organism',
  },
  {
    repo: 'RightNow-AI/openfang',
    name: 'openfang',
    group: 'INTERFACE',
    module: 'Own terminal + body',
    pattern: 'Agent Operating System: own shell, own sandbox, own device — the agent has a body',
  },
  {
    repo: 'patchy631/ai-engineering-hub',
    name: 'AI Engineering Hub',
    group: 'GOVERNANCE',
    module: 'Pattern library',
    pattern: 'Difficulty-graded recipes kept as reference doctrine',
  },
]

export const FUSION_GROUPS: FusionGroup[] = [
  'KERNEL',
  'COUNCIL',
  'MEMORY',
  'EVOLUTION',
  'TOOLS',
  'INTERFACE',
  'GOVERNANCE',
]

export const GROUP_ACCENT: Record<FusionGroup, string> = {
  KERNEL: 'text-amber-400 border-amber-400/30 bg-amber-400/5',
  COUNCIL: 'text-violet-400 border-violet-400/30 bg-violet-400/5',
  MEMORY: 'text-teal-300 border-teal-300/30 bg-teal-300/5',
  EVOLUTION: 'text-fuchsia-400 border-fuchsia-400/30 bg-fuchsia-400/5',
  TOOLS: 'text-emerald-400 border-emerald-400/30 bg-emerald-400/5',
  INTERFACE: 'text-orange-400 border-orange-400/30 bg-orange-400/5',
  GOVERNANCE: 'text-rose-400 border-rose-400/30 bg-rose-400/5',
}
