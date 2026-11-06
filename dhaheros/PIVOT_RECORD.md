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
