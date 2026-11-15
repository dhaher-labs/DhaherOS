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
