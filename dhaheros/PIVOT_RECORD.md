# DhaherOS — PIVOT RECORD (Decision Log Entry DL-37)

**Tanggal:** 2026-11-06
**Sumber instruksi:** Pernyataan langsung pemilik (chat 2026-11-06 malam):
> "kita dan semua roles sub agentsmu, kita butuh banyak roles. kita harus ubah Blackhornet ke arah yang berbeda."
**Dokumen arah:** `dhaheros/DhaherOS_Plan.md` v1.5 (salinan kanonis dari `upload/DhaherOS_Plan.md`, pemilik, 5 Nov 2026)

## Keputusan

Blackhornet Nexus bergeser identitas dari "autonomous hedge-fund sim" menjadi
**DhaherOS Control Plane** — platform kendali AI tiga skala (Personal OS / Project OS /
Institution OS) sesuai Plan §2. Blackhornet Nexus tidak dihapus: ia menjadi
**runtime layer** (11 seat eksekusi + mission pipeline) di dalam DhaherOS.

## Yang dieksekusi (bukti)

| Artefak | Bukti |
|---|---|
| Role Registry v1 — 595 roles / 27 divisi dari `upload/ROLES.txt` dianotasi ke skema RoleDefinition (Plan §9): domain (12 arsitektur Plan §8), skala OS, tier, capability, permission boundary, kriteria sukses, pemetaan runtime seat | `src/data/dhaheros/roles.json` (292 KB), generator `scripts/build_role_registry.ts` |
| Registry meta — divisi, domain, tier, roadmap fase 0–8 + gate (Plan §13), 5 keputusan OPEN utama | `src/data/dhaheros/registry.json` |
| API read-only `/api/registry/roles` (search q, filter division/domain/tier/scale, pagination) | `src/app/api/registry/roles/route.ts` |
| UI: DirectionPanel (pivot + 3 skala + roadmap), RoleRegistryPanel + RoleDetailDialog (browser 595 roles), rebrand Header/Footer/AgentRoster | `src/components/nexus/direction-panel.tsx`, `role-registry-panel.tsx`, `header.tsx`, `footer.tsx`, `agent-roster.tsx`, `page.tsx` |

## Status terhadap Plan

- Ini **early artifact P5 (Organization & Capability Engine)** yang dikerjakan lebih awal
  karena data roles sudah disiapkan pemilik; fase 0–4 tetap urutan resmi roadmap.
- Registry masih **config-driven read-only** — belum terhubung ke task runtime /
  policy enforcement; itu cakupan P1 (Control Plane) dan P5 penuh.
- 11 runtime seat (CMDR HORNET dls.) tetap mesin eksekusi; registry memetakan
  595 role → seat, bukan membuat 595 persona (anti persona-sprawl, Plan §15).

## Keputusan pemilik yang masih dibutuhkan (OPEN)

DL-09 internal vs komersial · DL-10 provider/anggaran · DL-13 matriks approval ·
DL-12 retensi/penghapusan · DL-01 nama produk final.

## Batas keselamatan (tidak berubah)

Tanpa push di luar window 12-jam · tanpa cron baru · tanpa echo token ·
perubahan ini lokal sandbox saja (belum ship ke repo manapun; ship mengikuti
window push autonomous-12j bila diminta).

---

# DL-38 — P0 gate: CONTINUE, P1 Control Plane v1 dieksekusi

**Tanggal:** 2026-11-06 malam
**Mandat:** Pemilik: "terserah" (chat 2026-11-06) → keputusan continue/revise/stop
P0 diambil dalam batas konservatif Plan §13.

## Keputusan

1. **P0 → LULUS (CONTINUE).** Bukti prototype (Role Registry v1, 595 roles,
   /api/registry/roles, UI browser) memenuhi gate P0.
2. **P1 → AKTIF & dieksekusi.** "Model task, state machine, persistence,
   event/audit log, cancellation, timeout, retry, recovery" (Plan §13 P1).

## Yang dibangun (bukti P1)

| Artefak | Bukti |
|---|---|
| Persistence | `prisma/schema.prisma`: ControlTask + TaskEvent (SQLite, db/custom.db) — task selamat antar-restart proses |
| State machine | `src/lib/control-plane-core.ts` — 8 status (QUEUED, WAITING_APPROVAL, RUNNING, DONE, FAILED, TIMEOUT, CANCELLED, DENIED), matriks transisi + `allowedTargets`, transisi liar → 409 |
| Policy binding (P5 parsial) | tier → risk (agent/officer=read_only, senior=local, lead/executive=gated); read_only + externalEffect → 422 TIER_VIOLATION; seat binding — actor lain → 403 ACCESS_DENIED tercatat di audit |
| API | POST/GET `/api/control/tasks`, GET `/api/control/tasks/:id` (jurnal), POST `/api/control/tasks/:id/actions` (run/approve/deny/complete/fail/cancel/retry) |
| Timeout/crash-recovery | lease `leaseUntil` per run; sweep lazy pada setiap read/api (NOL cron) → RUNNING expired → TIMEOUT berjurnal; FAILED/TIMEOUT → retry → QUEUED dengan batas attempts (1+maxRetries) |
| UI | `src/components/nexus/control-plane-panel.tsx` — buat task dari registry (role picker 595), chip status+filter, aksi per status, jurnal audit per task; integrasi kolom tengah page.tsx |

## Keputusan OPEN yang diisi sementara (reversible)

- **DL-13 (matriks approval)** — default konservatif: gated tier &/or
  externalEffect wajib approval `human-owner`; approve/deny hak eksklusif
  human-owner; semua penolakan teraudit. Menunggu keputusan pemilik final.
- DL-09 / DL-10 / DL-12 / DL-01 tetap OPEN.

## Batas keselamatan (tidak berubah)

Tanpa push · tanpa cron baru (sweep = lazy, tanpa scheduler) · tanpa echo
token · semua lokal sandbox; ship mengikuti window autonomous-12j bila
diminta.
