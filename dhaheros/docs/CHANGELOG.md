# Changelog — DhaherOS

Semua perubahan penting dicatat di sini. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [2026-11-15]

### Added
- run-59: UI shell "Dhaher OS" — adopsi Herald-OS (MIT © Luke The Dev) di-rename, glass design (menu bar, sidebar, dock + command bar Ctrl/Cmd+K, boot flash, toast), seluruh tab lama dipertahankan sebagai halaman; atribusi di NOTICE.md + Settings.
- run-59: fungsi hang — state `hung` di state machine (running→hung→running), executor SIGSTOP/SIGCONT process group + PAUSE timer timeout/budget (akunting tanpa waktu hang), API `POST /api/tasks/:id/hang` + `/resume` (deny-by-default 409 ter-audit), tombol Hang/Resume/Batal + badge hung di Tasks; AT-HG-01..04 PASS (verify_at 79/79).

### Fixed
- run-60a: sambungan LLM diperbaiki end-to-end — auth bearer `YAO_BRIDGE_TOKEN` pada jalur bridge Yao (`/api/openai/v1/chat/completions`, `/api/__yao/*`), provider `glm-chat` (openai-compatible → 127.0.0.1:3000, glm-4.6, secret_ref), patch alur `got_auth` (credential terkirim ke host terkonfigurasi → `final_got_auth=true`; origin pinning tetap: redirect chain tanpa credential).

### Security
- Swarm audit 40+ role (laporan docs/swarm/ R01–R48) — temuan utama terdokumentasi: control plane :3031 bind 0.0.0.0 tanpa token di semua endpoint (R01/R04/R11/R36); ACL bypass read `?org=` tanpa `subject` (R04/R13/R42); worker_id quote-injection HIGH (R37); nilai secret plaintext di sqlite (R01/R36). Zero-egress tetap utuh (semua endpoint 127.0.0.1).
- Patch ACL `requireOrgSubject` (src/entities.ts): query `?org=` tanpa `subject` → 403 `subject_required` + event `acl_read_denied` (deny-by-default, ter-audit) — menutup temuan ACL bypass R04/R13/R42.

[Unreleased]: item owner-gated (egress provider remote, auth token :3031, enkripsi secret) tetap OPEN per PROGRESS.md.

### 2026-11-17 — finalize wave (semua DA auto tuntas)
### Added
- DA-04: AuthN :3031 (state/api_token 0600 auto-provision; bearer/x-dhos-token; health open; auth_denied ter-audit rate-limited) + rate limit per-token/per-IP (429) + body cap (413); AT-AU-01..05.
- DA-15: gateway per-token bucket + body caps + eval-runs tokens_in/tokens_out/cost_usd (mock usage real, tanpa fabrikasi); AT-GW-04/05.
- DA-10: 4 halaman shell (Uplink/Registry/Kampus AI/Secrets) + kontrol schedules enable/disable/delete; gateway-first reads dgn fallback.
- DA-11: requirements.lock (9/9 sha256 real); installer duplikat diarsipkan.
- DA-13: archive/dead_code_20261117/ (24 file, 10.656 LOC).
- DA-14: tests/test_da14_python_security.py (30 PASS).
- DA-17: scripts/da17_drill.sh + ops/da17_drill.log terkommit (7/7 DRILL-PASS diregenerasi).
### Changed
- DA-04: supervisor health URL → /api/health (satu-satunya endpoint tanpa token); verify_at.sh fuser→ss (15 call-site) + preserve workspaces; UI proxy attach token server-side per port.
- DA-13: sovereign/unified_launcher/run_mvp_tests status jujur (exit code real, SystemExit=FAIL).
- DA-14: web_server/mesh_bus/radar bind loopback default + CORS ketat; shell.py env whitelist + killpg; DockerSandbox timeout+reaper; PermissionEngine wired (DHOS_SHELL_ROLE).
- DA-01: STATUS.md python re-baseline real 552/29/0.
### Security
- .gitignore + state/ (api_token, gateway_token tak pernah masuk git); 9 situs curl|bash dihapus (download-then-run); gateway fairness per-token; secret-scan staged diff finalize = 0 nilai.
### Fixed
- kampus-chat route import rusak (pre-existing); drill script bugs (pretty-JSON health grep, python one-liners, full-stop waits, wal/shm handling); verify fresh-db preflight tak lagi menghapus suite produksi.
- verify_at.sh **91/91 PASS / 0 FAIL** (84 lama + 7 baru) — tanpa regresi.
