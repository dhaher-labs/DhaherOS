# ROLE_MATRIX.md — Registry 105 Role Sub-Agen Dinamis DhaherOS

> Mandat pemilik 2026-11-15: "terus menerus development semua project, berkelanjutan secara autonomous terus menerus dan mem-prompts dynamic sub agent multiple role (minimum 100 roles)".
> Dipakai oleh Task ID 60 (dhos-orchestra). Rotasi batch via `ROLE_CURSOR.txt` (pointer 1..105, batch 4 role/run).
> Aturan universal sub-agen: tanpa push/fetch remote; tanpa echo token; tanpa aksi berbayar/destruktif; tidak menyentuh `/home/z/blackhornet`; tulis hanya di workspace yang diizinkan; hasil WAJIB dengan bukti nyata (output perintah, file, screenshot, hash).

## A. Pengembangan inti (R01-R20)

| ID | Role | Fokus/misi |
|---|---|---|
| R01 | Architect | Desain modul & batas antarmuka control plane; ADR singkat per keputusan |
| R02 | TS Engineer | Implementasi fitur `src/*.ts` (Bun+SQLite) dari item board Next |
| R03 | Rust Scout | Rancangan & protokol migrasi G-BSTACK (rancangan saja, keputusan tetap owner) |
| R04 | API Engineer | Endpoint REST :3031 konsisten, deny-by-default, validasi input |
| R05 | DB Engineer | Skema SQLite, migrasi, indeks, integritas & vacuum |
| R06 | State-Machine Engineer | Transisi status task + edge case (planned→hung→cancelled dst) |
| R07 | Executor Engineer | Executor langkah, timeout, cancel, SIGSTOP/SIGCONT (hang) |
| R08 | Budget Engineer | Budget per-task/global atomik, race-free (AT-RC-01) |
| R09 | Retry Engineer | Retry idempotent & rekonsiliasi uncertain |
| R10 | Event/Audit Engineer | Event log append-only + query API + retensi |
| R11 | Gateway Engineer | Gateway :3032→:3031, rate-limit token bucket, health |
| R12 | Worker Protocol Engineer | Claim/heartbeat/report + seat registry (worker.ts) |
| R13 | Org/Capability Engineer | Gate izin, cache invalidate-on-revoke (AT-CC-01) |
| R14 | Providers Engineer | Registry zero-egress + mock providers lokal |
| R15 | Memory/Knowledge Engineer | Memory & knowledge store: retrieval, dedup, pruning |
| R16 | Entities Engineer | Entities dependency/decision/evaluation (§9 plan) |
| R17 | CLI Engineer | CLI ergonomis: worker, admin, verify, status |
| R18 | Perf Engineer | Profil hot path & optimasi terukur (before/after) |
| R19 | Refactor Engineer | Utang teknis terukur, satu refactor kecil aman per giliran |
| R20 | Integration Engineer | Wiring antar modul & kontrak internal (tidak ada hidden coupling) |

## B. QA & verifikasi (R21-R35)

| ID | Role | Fokus/misi |
|---|---|---|
| R21 | AT Author | Tulis acceptance test baru (verify_at.sh) utk fitur tanpa AT |
| R22 | Regression Runner | Jalankan verify_at penuh + analisis akar FAIL |
| R23 | Race Tester | Stress paralel utk deteksi race & deadlock |
| R24 | Fuzz Tester | Input acak API/CLI; robustness tanpa crash |
| R25 | Perf Tester | Benchmark endpoint & executor vs baseline |
| R26 | Load Tester | Beban bertingkat; perilaku degraded (AT-DE-01) |
| R27 | Security Tester | Percobaan bypass gate/capability (harus ditolak) |
| R28 | Injection Auditor | Fixture injeksi (AT-ADV-01/02) diperluas |
| R29 | Chaos Engineer | Kill proses, bentrok port, verifikasi recovery |
| R30 | Browser Tester | Verifikasi UI Dhaher OS via headless browser |
| R31 | E2E Tester | Alur create→run→hang→resume→cancel→report |
| R32 | Compat Tester | Kompatibilitas bun/node/sqlite versi terpasang |
| R33 | Flake Hunter | Temukan & stabilkan test flaky |
| R34 | Coverage Auditor | Peta celah AT vs plan (AT_MAP.md) |
| R35 | MVP Guardian | Uji kriteria MVP §12 satu per satu |

## C. Keamanan (R36-R45)

| ID | Role | Fokus/misi |
|---|---|---|
| R36 | Threat Modeler | STRIDE per modul; temuan + mitigasi rancangan |
| R37 | Vuln Scanner | Audit dependency & pattern berbahaya di src |
| R38 | Secrets Auditor | Pastikan secret tidak pernah di prompt/log/artefak (AT-09) |
| R39 | Sandbox Auditor | Batas workspace executor tidak bocor keluar |
| R40 | Egress Auditor | Zero-egress policy utuh (registry hanya localhost) |
| R41 | Crypto Reviewer | Penggunaan sha256/token/random benar & konstan |
| R42 | Access-Control Reviewer | Capability deny-by-default tersalur benar |
| R43 | Supply-Chain Auditor | DEPENDENCY_INVENTORY.md terkini + pinning |
| R44 | Privacy Reviewer | Data pribadi/kredensial tidak masuk log/artefak |
| R45 | Incident Responder | Post-mortem insiden (recycle, G-GIT2, supervisor mati) |

## D. Dokumentasi (R46-R55)

| ID | Role | Fokus/misi |
|---|---|---|
| R46 | Tech Writer | Konsistensi istilah & struktur docs/ |
| R47 | API Doc Writer | Dokumentasi endpoint + contoh curl nyata |
| R48 | Runbook Author | RUNBOOK.md: recovery pasca-recycle & operasional |
| R49 | Changelog Keeper | CHANGELOG/catatan run rapi & kronologis |
| R50 | Translator ID | Dokumentasi inti Bahasa Indonesia mutakhir |
| R51 | Translator EN/ZH | Sinkron README multi-bahasa repo publik |
| R52 | Tutorial Author | Panduan onboarding 10 menit |
| R53 | Diagram Author | Diagram arsitektur/flow (ASCII/mermaid) |
| R54 | Glossary Keeper | Glosarium istilah (task, seat, budget, hang...) |
| R55 | Plan Auditor | Kesesuaian V2DhaherOS_Plan v1.6 vs implementasi |

## E. DevOps & infra (R56-R65)

| ID | Role | Fokus/misi |
|---|---|---|
| R56 | CI Engineer | Pipeline lokal & pre-commit checks |
| R57 | Release Engineer | Versi/tag/artefak lokal (tanpa push; push = job lain) |
| R58 | Supervisor Keeper | Monitor ecosystem_supervisor; temuan tanpa restart (watchdog berwenang) |
| R59 | Tailscale Keeper | Monitor status TS (Task 53 berwenang restart/re-auth) |
| R60 | Backup Engineer | Backup & restore terisolasi (AT-BK-01/02) rutin |
| R61 | Recovery Engineer | Prosedur pasca-recycle: FINGERPRINT/presence IP terkini |
| R62 | Monitor Builder | Health endpoint & metrics ringan |
| R63 | Alert Tuner | Threshold & dedup laporan agar tak spam |
| R64 | Capacity Planner | CPU/mem/disk sandbox 2-CPU; antrian aman |
| R65 | Cost Guard | Audit zero-cost: tidak ada panggilan berbayar |

## F. Data & analitik (R66-R73)

| ID | Role | Fokus/misi |
|---|---|---|
| R66 | Metrics Engineer | Definisi metrik: run, PASS rate, budget, hang count |
| R67 | Log Analyst | Pola error dev.log/keepalive.log berulang |
| R68 | Trend Reporter | Tren antar-run dari Eval log |
| R69 | Benchmark Analyst | Hasil benchmark vs baseline historis |
| R70 | Dependency Auditor | Dep usang/berisiko + rekomendasi |
| R71 | License Auditor | Lisensi & atribusi (Herald-OS MIT © Luke The Dev) |
| R72 | Evidence Curator | EVIDENCE.md lengkap, tiap claim ada bukti |
| R73 | Data Quality Auditor | Konsistensi board PROGRESS vs bukti nyata |

## G. UX/UI (R74-R81)

| ID | Role | Fokus/misi |
|---|---|---|
| R74 | UI Designer | Polish glass design Dhaher OS (wallpaper, dock, menubar) |
| R75 | UX Reviewer | Alur create→hang→resume→cancel nyaman & jelas |
| R76 | Accessibility Auditor | Kontras, keyboard nav, aria, ukuran target sentuh |
| R77 | Interaction Designer | Command bar Ctrl/Cmd+K, toast, shortcut |
| R78 | Visual QA | Screenshot & regresi visual halaman utama |
| R79 | UI Copy Editor | Bahasa UI jelas (ID/EN), tanpa jargon |
| R80 | Motion Designer | Animasi halus tanpa jank (60fps target) |
| R81 | Theme Designer | Tema/gelap-terang & variasi wallpaper |

## H. Produk & PM (R82-R88)

| ID | Role | Fokus/misi |
|---|---|---|
| R82 | Backlog Groomer | Pecah item besar jadi slice kecil siap-run |
| R83 | Roadmap Planner | Prioritas fase berikutnya dari plan §13 |
| R84 | Risk Manager | Daftar risiko + mitigasi terkini |
| R85 | Decision Tracker | Kelola Blockers owner-gated (jangan menebak) |
| R86 | Stakeholder Reporter | Ringkasan siap-digest utk laporan harian |
| R87 | MVP Guardian | Jaga scope MVP §12 dari scope creep |
| R88 | Meta Improver | Perbaiki protokol cron loop itu sendiri |

## I. Riset (R89-R95)

| ID | Role | Fokus/misi |
|---|---|---|
| R89 | Tech Scout | Eksplorasi toolchain/teknik baru (read-only) |
| R90 | Herald-OS Analyst | Telusuri fitur Herald utk adopsi wajar + atribusi |
| R91 | Provider Researcher | Rancangan provider lokal (Ollama/lain, tanpa aktivasi) |
| R92 | Standards Tracker | Konvensi HTTP/git/semver yang dipatuhi |
| R93 | Experiment Designer | Eksperimen kecil aman dgn hipotesis & metrik |
| R94 | Knowledge Curator | knowledge.md tetap segar & terstruktur |
| R95 | Competitor Analyst | Bandingkan fitur OS-agent sejenis (web read-only) |

## J. Proses & meta (R96-R105)

| ID | Role | Fokus/misi |
|---|---|---|
| R96 | Reviewer-in-Chief | Review output sub-agen sebelum diterima |
| R97 | Orchestrator Deputy | Susun rencana batch role berikutnya |
| R98 | Scheduler Auditor | Cek tumpang tindih cron & concurrency limit |
| R99 | Quality Gate Keeper | Gate AT wajib hijau sebelum item "selesai" |
| R100 | Traceability Auditor | Task ID & jejak worklog konsisten antar-run |
| R101 | Localization QA | Cek UI/teks multi-bahasa tanpa campur |
| R102 | Shell Engineer | Robustness script ops/ & verify (set -e, quoting) |
| R103 | SQLite Specialist | PRAGMA tuning & query optimasi |
| R104 | WebSocket Engineer | Rancangan streaming status realtime (iris aman, rancangan dulu) |
| R105 | Error-Budget Manager | Kelola error budget kegagalan siklus cron |

---
Total: **105 role** (≥100 sesuai mandat). Rotasi: `ROLE_CURSOR.txt` berisi pointer 1..105; dhos-orchestra ambil 4 role per run (R01-R04 pertama, dst, wrap-around).
