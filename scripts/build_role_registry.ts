/**
 * DhaherOS Role Registry builder
 * Source of truth : upload/ROLES.txt (595 roles / 27 divisions, hand-curated by owner)
 * Output          : src/data/dhaheros/roles.json  (annotated RoleDef list)
 *                   src/data/dhaheros/registry.json (RegistryMeta: divisions, domains, roadmap, direction)
 *
 * Design principle (DhaherOS_Plan.md §8/§15): capability/organization engine via
 * config-validated RoleDefinitions — NOT hand-written static personas.
 * Every role gets: domain mapping (12 architecture domains), OS scale, tier,
 * capability set, permission boundary, success criteria, runtime seat mapping.
 *
 * Run: bun scripts/build_role_registry.ts
 */

import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs'
import path from 'node:path'

// ── DhaherOS 12 architecture domains (Plan §8) ──────────────────────────
const DOMAINS = [
  'Human Control & Experience',
  'Identity & Governance',
  'Intelligence & Planning',
  'Orchestration & Work Management',
  'Federated Agent Runtimes',
  'Capability & Organization Engine',
  'Tools & Access',
  'Knowledge & Memory',
  'Rust Core Infrastructure',
  'Domain Operations',
  'Evaluation & Evolution',
] as const
type Domain = (typeof DOMAINS)[number]

type OSScale = 'personal' | 'project' | 'institution'
type Tier = 'executive' | 'lead' | 'senior' | 'officer' | 'agent'

// Seat = executable runtime layer (the 11 Nexus agents). Registry maps every
// role to the seat that would execute it + its mission phases.
type Seat = 'commander' | 'scout' | 'analyst' | 'strategist' | 'skeptic' | 'cto' | 'cfo' | 'moderator' | 'synthesizer' | 'evolver' | 'architect'

const SEAT_PHASES: Record<Seat, string[]> = {
  commander: ['briefing'],
  scout: ['recon'],
  analyst: ['analysis'],
  strategist: ['debate'],
  skeptic: ['debate'],
  cto: ['debate'],
  cfo: ['debate'],
  moderator: ['consensus'],
  synthesizer: ['synthesis'],
  evolver: ['review'],
  architect: ['forge', 'sandbox', 'evaluate'],
}

const DOMAIN_CRITERIA: Record<Domain, string> = {
  'Human Control & Experience': 'Operator melihat status sebenarnya (termasuk denied/stale/error); nol sukses palsu di UI.',
  'Identity & Governance': 'Keputusan tercatat dengan alasan + batas wewenang; akses tanpa izin ditolak & tercatat.',
  'Intelligence & Planning': 'Output berlabel [FACT]/[INFERENCE]/[UNKNOWN] dan dapat diverifikasi ke sumber primer.',
  'Orchestration & Work Management': 'Task berpindah state konsisten; timeout/retry/cancellation tercatat tanpa sukses palsu.',
  'Federated Agent Runtimes': 'Adapter hanya mengiklankan capability yang benar-benar diuji; kegagalan dieksplisitkan.',
  'Capability & Organization Engine': 'Konfigurasi role/capability tervalidasi tanpa membuat runtime baru per jabatan.',
  'Tools & Access': 'Least privilege; setiap pemakaian tool terikat scope dan tercatat di audit trail.',
  'Knowledge & Memory': 'Setiap record punya provenance (sumber, versi, locator) dan dapat dicabut sampai turunannya.',
  'Rust Core Infrastructure': 'State/backup/observability lulus pemeriksaan restore terisolasi; recovery tanpa fake success.',
  'Domain Operations': 'Hasil kerja berupa artefak yang dapat diaudit dengan kriteria selesai terukur.',
  'Evaluation & Evolution': 'Penilaian berbasis bukti (tes/diff/evaluator); klaim tanpa bukti dianggap gagal.',
}

const TIER_PERMISSION: Record<Tier, string> = {
  executive: 'Keputusan strategis di gerbang approval human-owner; tidak mengeksekusi efek eksternal sendiri.',
  lead: 'Eksekusi dalam policy divisinya; perubahan remote/berbayar wajib approval terikat payload.',
  senior: 'Eksekusi lokal terbatas pada workspace yang diotorisasi; output wajib lewat evaluasi.',
  officer: 'Mode usulan: produksi draft/analisis saja; tanpa efek eksternal tanpa persetujuan.',
  agent: 'Read + compute only di sandbox; kill-switch dan stop-cap dapat membatalkan kapan pun.',
}

// Division-level capability templates (config-driven, bukan persona tulisan tangan)
const DIVISION_CAPS: Record<number, string[]> = {
  1: ['strategy', 'governance', 'decision-rights', 'oversight'],
  2: ['research', 'valuation', 'thesis', 'monitoring'],
  3: ['macro-view', 'positioning', 'risk-return', 'regime-awareness'],
  4: ['statistics', 'backtesting', 'signal-research', 'modeling'],
  5: ['llm-ops', 'agent-engineering', 'evaluation', 'rag'],
  6: ['hypothesis', 'literature', 'reproducibility', 'peer-review'],
  7: ['pipelines', 'etl', 'data-quality', 'analytics'],
  8: ['market-data', 'ingestion', 'normalization', 'provenance'],
  9: ['execution', 'tc-analysis', 'liquidity', 'surveillance'],
  10: ['allocation', 'optimization', 'exposure', 'rebalancing'],
  11: ['limit-monitoring', 'stress-test', 'drawdown', 'kill-switch'],
  12: ['software-engineering', 'systems-design', 'api', 'maintainability'],
  13: ['provisioning', 'reliability', 'networking', 'capacity'],
  14: ['threat-modeling', 'hardening', 'incident-response', 'secrets'],
  15: ['validation', 'bias-detection', 'oos-testing', 'attribution'],
  16: ['pricing-models', 'numerics', 'calibration', 'hedging'],
  17: ['reconciliation', 'settlement', 'process-automation', 'reporting'],
  18: ['cash-flow', 'funding', 'collateral', 'liquidity-planning'],
  19: ['accounting', 'reporting', 'fpna', 'audit-trail'],
  20: ['legal-review', 'contract', 'regulatory', 'counsel'],
  21: ['policy-enforcement', 'aml-kyc', 'monitoring', 'reg-reporting'],
  22: ['controls-testing', 'continuous-audit', 'evidence', 'findings'],
  23: ['talent', 'performance', 'workforce-planning', 'culture'],
  24: ['lp-relations', 'reporting', 'fundraising', 'comms'],
  25: ['positioning', 'content', 'distribution', 'brand'],
  26: ['osint', 'knowledge-graph', 'source-verification', 'synthesis'],
  27: ['speculation', 'prototyping', 'frontier-research', 'safety'],
}

// 27 divisions → DhaherOS domain + primary OS scale + runtime seat
const DIVISION_MAP: Record<number, { domain: Domain; scale: OSScale; seat: Seat }> = {
  1: { domain: 'Identity & Governance', scale: 'institution', seat: 'commander' },
  2: { domain: 'Domain Operations', scale: 'institution', seat: 'analyst' },
  3: { domain: 'Domain Operations', scale: 'institution', seat: 'strategist' },
  4: { domain: 'Domain Operations', scale: 'institution', seat: 'architect' },
  5: { domain: 'Intelligence & Planning', scale: 'project', seat: 'architect' },
  6: { domain: 'Intelligence & Planning', scale: 'project', seat: 'scout' },
  7: { domain: 'Knowledge & Memory', scale: 'project', seat: 'analyst' },
  8: { domain: 'Knowledge & Memory', scale: 'project', seat: 'scout' },
  9: { domain: 'Tools & Access', scale: 'institution', seat: 'architect' },
  10: { domain: 'Domain Operations', scale: 'institution', seat: 'analyst' },
  11: { domain: 'Evaluation & Evolution', scale: 'institution', seat: 'skeptic' },
  12: { domain: 'Orchestration & Work Management', scale: 'project', seat: 'architect' },
  13: { domain: 'Rust Core Infrastructure', scale: 'project', seat: 'architect' },
  14: { domain: 'Rust Core Infrastructure', scale: 'project', seat: 'skeptic' },
  15: { domain: 'Evaluation & Evolution', scale: 'institution', seat: 'evolver' },
  16: { domain: 'Domain Operations', scale: 'institution', seat: 'architect' },
  17: { domain: 'Orchestration & Work Management', scale: 'institution', seat: 'synthesizer' },
  18: { domain: 'Domain Operations', scale: 'institution', seat: 'cfo' },
  19: { domain: 'Domain Operations', scale: 'institution', seat: 'cfo' },
  20: { domain: 'Identity & Governance', scale: 'institution', seat: 'moderator' },
  21: { domain: 'Identity & Governance', scale: 'institution', seat: 'moderator' },
  22: { domain: 'Evaluation & Evolution', scale: 'institution', seat: 'evolver' },
  23: { domain: 'Human Control & Experience', scale: 'institution', seat: 'moderator' },
  24: { domain: 'Human Control & Experience', scale: 'institution', seat: 'synthesizer' },
  25: { domain: 'Human Control & Experience', scale: 'institution', seat: 'synthesizer' },
  26: { domain: 'Knowledge & Memory', scale: 'personal', seat: 'scout' },
  27: { domain: 'Intelligence & Planning', scale: 'personal', seat: 'strategist' },
}

// ── Parsing helpers ──────────────────────────────────────────────────────
const EMOJI_RE = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}\u{2B00}-\u{2BFF}]/gu

function stripEmoji(s: string): string {
  return s.replace(EMOJI_RE, '').replace(/\s+/g, ' ').trim()
}

const LOWER_WORDS = new Set(['/', '&', 'of', 'and', 'the'])

function titleCase(s: string): string {
  return s
    .toLowerCase()
    .split(/\s+/)
    .map((w, i) => (i > 0 && LOWER_WORDS.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ')
}

function cleanDivisionName(raw: string): string {
  let s = stripEmoji(raw)
  s = s.replace(/\bdivision\b/gi, '').replace(/\s*\/\s*/g, ' / ').trim()
  return titleCase(s)
    .replace(/\bAi\b/g, 'AI')
    .replace(/\bHr\b/g, 'HR')
    .replace(/\bIt\b/g, 'IT')
    .replace(/\bUx\b/g, 'UX')
}

function stripMd(s: string): string {
  return s.replace(/\*\*/g, '').trim()
}

function deriveTier(name: string): Tier {
  const n = name.toLowerCase()
  if (/\b(agent)\b/.test(n)) return 'agent'
  if (/^(c[a-z]*o|chief|founder|chairman|president|board)\b/.test(n) || /\bhead of\b|\bdirector\b|\bgeneral counsel\b|\bdeputy cio\b/.test(n))
    return 'executive'
  if (/\b(vp|lead|principal|fellow|manager|pm)\b/.test(n) || /\bcommittee\b/.test(n)) return 'lead'
  if (/\bsenior\b/.test(n)) return 'senior'
  if (/\b(junior|assistant|associate|apprentice)\b/.test(n)) return 'officer'
  return 'officer'
}

// ── Parse ROLES.txt ──────────────────────────────────────────────────────
const ROOT = path.resolve(process.cwd())
const src = readFileSync(path.join(ROOT, 'upload', 'ROLES.txt'), 'utf8')
const lines = src.split(/\r?\n/)

interface Division {
  no: number
  name: string
  blurb: string
}
interface RawRole {
  id: number
  name: string
  division: number
  subgroup?: string
}

const divisions: Division[] = []
const roles: RawRole[] = []
let curDiv = 0
let curSub: string | undefined
let blurbBuf: string[] = []
let seenFirstRole = false

for (const rawLine of lines) {
  const line = rawLine.trim()
  if (!line || line.startsWith('---')) continue

  const divM = line.match(/^#\s+(\d+)\.\s+(.+)$/)
  if (divM) {
    curDiv = parseInt(divM[1], 10)
    divisions.push({ no: curDiv, name: cleanDivisionName(divM[2]), blurb: '' })
    curSub = undefined
    blurbBuf = []
    seenFirstRole = false
    continue
  }
  const subM = line.match(/^#{2,3}\s+(.+)$/)
  if (subM) {
    curSub = stripMd(stripEmoji(subM[1]))
    continue
  }
  const roleM = line.match(/^(\d+)\.\s+(.+)$/)
  if (roleM && curDiv > 0) {
    const name = stripMd(stripEmoji(roleM[2]))
    if (!name) continue
    roles.push({ id: parseInt(roleM[1], 10), name, division: curDiv, subgroup: curSub })
    seenFirstRole = true
    continue
  }
  // commentary line → candidate division blurb (only before first role)
  if (!seenFirstRole && curDiv > 0 && blurbBuf.length < 2) {
    const t = stripMd(line)
    if (t.length > 8 && !t.startsWith('[')) blurbBuf.push(t)
  }
}

for (const d of divisions) {
  d.blurb = (blurbBuf.length ? blurbBuf.join(' ') : '').slice(0, 160)
}

// ── Annotate roles ───────────────────────────────────────────────────────
const divName = new Map(divisions.map((d) => [d.no, d.name]))

const annotated = roles.map((r) => {
  const map = DIVISION_MAP[r.division] ?? { domain: 'Domain Operations' as Domain, scale: 'institution' as OSScale, seat: 'analyst' as Seat }
  const tier = deriveTier(r.name)
  return {
    id: r.id,
    name: r.name,
    division: divName.get(r.division) ?? `Division ${r.division}`,
    divisionNo: r.division,
    subgroup: r.subgroup ?? undefined,
    domain: map.domain,
    scale: map.scale,
    tier,
    capabilities: DIVISION_CAPS[r.division] ?? ['analysis', 'execution', 'reporting'],
    permission: TIER_PERMISSION[tier],
    successCriteria: DOMAIN_CRITERIA[map.domain],
    seat: map.seat,
    phases: SEAT_PHASES[map.seat],
  }
})

// ── Registry meta ────────────────────────────────────────────────────────
const domainCounts = new Map<string, number>()
for (const r of annotated) domainCounts.set(r.domain, (domainCounts.get(r.domain) ?? 0) + 1)

const divCounts = new Map<number, number>()
for (const r of annotated) divCounts.set(r.divisionNo, (divCounts.get(r.divisionNo) ?? 0) + 1)

const ROADMAP: { id: string; name: string; focus: string; gate: string; status: 'active' | 'queued'; artifact?: string }[] = [
  {
    id: 'P0',
    name: 'Spesifikasi & Audit Aset',
    focus: 'Audit repo, runtime, kebutuhan koneksi/data; prototype satu pekerjaan nyata sebelum MVP dikunci.',
    gate: 'Bukti prototype ditinjau; kriteria continue/revise/stop disepakati.',
    status: 'active',
    artifact: 'DhaherOS_Plan.md v1.5 tersedia; Role Registry v1 dibangun (595 roles terstruktur).',
  },
  {
    id: 'P1',
    name: 'Control Plane',
    focus: 'Model task, state machine, persistence, event/audit log, cancellation, timeout, retry, recovery.',
    gate: 'Tes sukses/crash-restart/timeout/retry/denial lulus.',
    status: 'queued',
  },
  {
    id: 'P2',
    name: 'Satu Executor Nyata',
    focus: 'Satu executor terpilih → workspace uji; artefak, diff, laporan tertelusur.',
    gate: 'Bukti build/test/diff/evaluator mendukung tiap klaim.',
    status: 'queued',
  },
  {
    id: 'P3',
    name: 'Runtime Kedua',
    focus: 'Integrasi runtime kedua; lifecycle, error, resume, pemilihan by-capability.',
    gate: 'Kegagalan ditangani konsisten; adapter hanya iklankan fitur teruji.',
    status: 'queued',
  },
  {
    id: 'P4',
    name: 'Knowledge & RAG Fabric',
    focus: 'Sumber pilihan pemilik: ingest/index, provenance, ACL, sitasi, revoke/delete.',
    gate: 'ACL otoritatif saat retrieval + pra-model; purge lifecycle lulus.',
    status: 'queued',
  },
  {
    id: 'P5',
    name: 'Organization & Capability Engine',
    focus: 'Organisasi/divisi/role/capability registry, komposisi tim, workflow, policy binding.',
    gate: 'Konfigurasi tervalidasi tanpa runtime baru per role.',
    status: 'queued',
    artifact: 'Early artifact: Role Registry v1 (roles.json + /api/registry/roles) — config-driven.',
  },
  {
    id: 'P6',
    name: 'Tools, Provider & Credential',
    focus: 'Execution gateway, provider registry (OpenAI-compat + Anthropic native), approval outbound.',
    gate: 'Credential terikat host; disclosure konteks remote & stop diuji.',
    status: 'queued',
  },
  {
    id: 'P7',
    name: 'UI & Workflow Domain',
    focus: 'Provider profile, RAG source manager, memory lifecycle, chat citations/context disclosure.',
    gate: 'State denied/stale/no-result/error jujur; navigasi keyboard teruji.',
    status: 'queued',
  },
  {
    id: 'P8',
    name: 'Operasi Otonom',
    focus: 'Trigger, jadwal, goal tracking, inisiatif, evaluasi, capability terkontrol.',
    gate: 'Alasan tindakan + budget/izin/stop/recovery terbukti vs baseline.',
    status: 'queued',
  },
]

const meta = {
  generated: new Date().toISOString(),
  source: 'upload/ROLES.txt (owner-curated catalog) → annotated per DhaherOS_Plan.md v1.5',
  counts: {
    roles: annotated.length,
    divisions: divisions.length,
    domains: domainCounts.size,
    seats: 11,
  },
  divisions: divisions.map((d) => ({
    no: d.no,
    name: d.name,
    blurb: d.blurb,
    domain: DIVISION_MAP[d.no]?.domain ?? 'Domain Operations',
    scale: DIVISION_MAP[d.no]?.scale ?? 'institution',
    seat: DIVISION_MAP[d.no]?.seat ?? 'analyst',
    count: divCounts.get(d.no) ?? 0,
  })),
  domains: [...domainCounts.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
  tiers: ['executive', 'lead', 'senior', 'officer', 'agent'].map((t) => ({
    tier: t,
    count: annotated.filter((r) => r.tier === t).length,
    permission: TIER_PERMISSION[t as Tier],
  })),
  roadmap: ROADMAP,
  direction: {
    statement:
      'PIVOT (instruksi pemilik 2026-11-06): Blackhornet bergeser dari "hedge fund sim" menjadi DhaherOS — control plane AI tiga skala (Personal/Project/Institution). 595 roles bukan persona statis: registry terstruktur (domain, tier, capability, permission, kriteria sukses) yang dipetakan ke 11 runtime seat eksekusi. Prinsip Plan §15: bangun capability engine dulu, bukan persona sprawl.',
    scales: [
      { id: 'personal', name: 'Personal OS', desc: 'Tujuan, tugas, jadwal, riset pribadi, catatan, keputusan, pengingat.' },
      { id: 'project', name: 'Project OS', desc: 'Repository, aplikasi, eksperimen, dokumentasi, pengujian, deployment.' },
      { id: 'institution', name: 'Institution OS', desc: 'Labs, perusahaan, quant desk, operasi media, komunitas — divisi & kebijakan sendiri.' },
    ],
    openDecisions: [
      'DL-09: produk internal atau komersial — pengguna pertama & model pendapatan',
      'DL-10: provider/model & anggaran per task/hari/bulan',
      'DL-13: matriks approval & stop-cap per tingkat risiko aksi',
      'DL-12: retensi/penghapusan task, log, knowledge, artefak, cache',
      'DL-01: nama produk final (DhaherOS = nama proyek, branding terbuka)',
    ],
  },
}

// ── Write outputs ────────────────────────────────────────────────────────
const outDir = path.join(ROOT, 'src', 'data', 'dhaheros')
mkdirSync(outDir, { recursive: true })
writeFileSync(path.join(outDir, 'roles.json'), JSON.stringify(annotated))
writeFileSync(path.join(outDir, 'registry.json'), JSON.stringify(meta, null, 2))

// Canonical plan archive
const canonDir = path.join(ROOT, 'dhaheros')
mkdirSync(canonDir, { recursive: true })
copyFileSync(path.join(ROOT, 'upload', 'DhaherOS_Plan.md'), path.join(canonDir, 'DhaherOS_Plan.md'))

console.log(`roles=${annotated.length} divisions=${divisions.length} domains=${domainCounts.size}`)
console.log(`id range: ${annotated[0]?.id}..${annotated[annotated.length - 1]?.id}`)
const tierTally: Record<string, number> = {}
for (const r of annotated) tierTally[r.tier] = (tierTally[r.tier] ?? 0) + 1
console.log('tiers:', JSON.stringify(tierTally))
console.log('divisions:', divisions.map((d) => `${d.no}:${d.name}(${divCounts.get(d.no)})`).join(', '))
