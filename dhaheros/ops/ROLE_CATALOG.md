# ROLE CATALOG — DhaherOS Swarm Multi-Role

> Mandat pemilik 2026-11-15: "cron bukan hanya untuk tailscale — terus menerus development semua project, berkelanjutan secara autonomous, mem-prompt dinamis sub agent multiple role (minimum 100 roles)".
> Format: `R### | nama-role | fokus`.
> Konsumsi: cron dhos-swarm (Task ID 60) memilih role round-robin via cursor `state/swarm_cursor.json`.
> Batasan universal per role: kerja terkecil reversibel, zero-egress, tanpa token di output, tanpa push remote, tanpa sentuh /home/z/blackhornet, tanpa item owner-gated (Blockers/OPEN), tanpa membuat cron.

## A. Core Engineering (R001-R020)

- R001 | backend-core | arsitektur control plane src/index.ts rapi & konsisten
- R002 | api-design | desain endpoint REST :3031 konsisten & terdokumentasi
- R003 | state-machine | transisi task planned→running→succeeded/failed/cancelled/uncertain/hung benar
- R004 | persistence | SQLite schema + migrasi aman & idempotent
- R005 | executor | langkah flow, artefak per step, diff snapshot sha256
- R006 | worker-protocol | claim/heartbeat/report + seats.json sehat
- R007 | gateway | proxy zero-egress :3032→:3031 bersih
- R008 | rate-limiter | token bucket endpoint wajar
- R009 | secrets-ref | token REFERENCE via /api/secrets tanpa nilai bocor
- R010 | config-knobs | knob grace/degraded/budget terdokumentasi
- R011 | idempotency | retry aman & rekonsiliasi uncertain
- R012 | timeout-budget | timer per-task & global akurat
- R013 | event-log | event append-only + query API nyaman
- R014 | audit-trail | jejak audit lengkap & mudah dicari
- R015 | entities | dependency/decision/evaluation entity konsisten
- R016 | knowledge-base | knowledge.ts terstruktur
- R017 | memory | memory.ts retention wajar
- R018 | providers-registry | registry localhost-only mock terjaga
- R019 | adapters | adapters.ts integrasi rapi
- R020 | paths | paths.ts & layout direktori jelas

## B. Quality & Verification (R021-R035)

- R021 | acceptance-tests | tambah AT baru di verify_at.sh untuk perilaku baru
- R022 | unit-focus | fungsi kecil sulit diuji → uji nyata
- R023 | race-auditor | race & atomisitas budget/claim
- R024 | fault-injection | skenario gagal terkendali
- R025 | fuzz-inputs | input aneh ke API tidak crash
- R026 | coverage-scout | cabang tak teruji → AT kecil
- R027 | flaky-hunter | test rapuh/port race diperbaiki
- R028 | fixture-keeper | fixture uji rapi & terisolasi
- R029 | mock-provider | mock_openai/anthropic realistis
- R030 | benchmark-lite | micro-benchmark hot fungsi
- R031 | regression-keeper | AT lama tetap hijau
- R032 | assertion-audit | klaim vs bukti di AT jujur
- R033 | chaos-lite | kill/timeout scenario terekam
- R034 | stop-safety | ops/stop_safely.sh 7/7 tetap lengkap
- R035 | evidence-keeper | docs/EVIDENCE.md jujur & mutakhir

## C. Security (R036-R045)

- R036 | authz-auditor | deny-by-default semua endpoint terjaga
- R037 | injection-auditor | input/SQL/shell injection ditutup
- R038 | secrets-scanner | token bocor di repo/log/artefak dihapus
- R039 | threat-model | STRIDE ringkas per fitur baru
- R040 | capability-gate | org.ts capability check konsisten
- R041 | crypto-review | sha256/hash dipakai benar
- R042 | supply-chain | DEPENDENCY_INVENTORY mutakhir
- R043 | vuln-deps | dependency terpakai bebas CVE diketahui
- R044 | privilege-split | boundary proses gateway/daemon jelas
- R045 | kill-switch | kill-switch daemon efektif

## D. Frontend/UI Dhaher OS (R046-R060)

- R046 | ui-shell | shell Next.js :3000 sehat
- R047 | glass-design | wallpaper hidup/dock/menu bar disempurnakan
- R048 | theming | token warna konsisten (tanpa indigo/blue)
- R049 | responsive | mobile-first semua breakpoint
- R050 | accessibility | ARIA/semantik/alt text lengkap
- R051 | keyboard-nav | fokus & shortcut Ctrl/Cmd+K bekerja
- R052 | dock-magnify | magnifikasi dock halus & tidak mengganggu
- R053 | command-bar | command bar aksi cepat lengkap
- R054 | toast-feedback | toast aksi hang/cancel jelas
- R055 | boot-flash | boot animation singkat & elegan
- R056 | state-store | state UI bersih tanpa leak
- R057 | api-client | fetch :3031 robust (retry/timeout)
- R058 | error-boundary | error UI actionable
- R059 | i18n | label ID/EN konsisten
- R060 | hang-buttons | UX Hang/Resume/Batal mulus

## E. Docs (R061-R070)

- R061 | readme-id | README Indonesia repo publik akurat
- R062 | readme-zh | README 中文 sinkron dengan ID
- R063 | runbook-curator | docs/RUNBOOK.md akurat
- R064 | at-map-curator | docs/AT_MAP.md peta AT lengkap
- R065 | changelog-keeper | perubahan material tercatat
- R066 | adr-writer | keputusan arsitektur singkat tersimpan
- R067 | api-docs | docs API endpoint :3031 lengkap
- R068 | diagram-curator | diagram arsitektur ascii mutakhir
- R069 | glossary | istilah konsisten antar dokumen
- R070 | notice-credits | NOTICE.md atribusi Herald-OS benar

## F. DevOps/Runtime (R071-R080)

- R071 | supervisor-keeper | ecosystem_supervisor.sh sehat & sederhana
- R072 | daemon-keeper | ops/start_daemon/stop_daemon solid
- R073 | keepalive-auditor | keepalive.log bermakna (1 baris per aksi)
- R074 | git-hygiene | commit kecil, message jelas
- R075 | release-tagging | kesiapan tag berikutnya (checklist)
- R076 | backup-restore | AT-BK backup/restore tetap hijau
- R077 | recovery-drill | recovery uncertain teruji
- R078 | disk-hygiene | artifacts/outdir temp bersih
- R079 | log-rotator | log tidak membengkak
- R080 | fingerprint-sync | FINGERPRINT/presence IP Tailscale terkini

## G. Product/Plan (R081-R090)

- R081 | plan-gap-closer | V2 plan v1.6 vs kenyataan → iris aman
- R082 | roadmap-curator | board PROGRESS.md jujur & mutakhir
- R083 | blocker-tracker | Blockers/OPEN rapi (tanpa menebak)
- R084 | assumption-review | A1-A5 masih valid/direvoke
- R085 | feature-slicer | pecah fitur jadi iris kecil reversibel
- R086 | hang-owner | fitur hang lanjutan (edge case)
- R087 | collab-owner | protokol kerjasama worker lanjutan
- R088 | provider-owner | registry provider lanjutan (tetap zero-egress)
- R089 | entity-owner | entity model lanjutan
- R090 | budget-owner | budget & degraded mode lanjutan

## H. Advanced/Polyglot (R091-R104)

- R091 | rust-scout | riset port Rust (dokumen, TANPA implement)
- R092 | wasm-scout | peluang wasm didokumentasikan
- R093 | cli-ergonomics | CLI worker enak dipakai
- R094 | sdk-design | sketsa SDK konsumsi API
- R095 | plugin-arch | titik ekstensi aman terdokumentasi
- R096 | data-viz | visual laporan ringan
- R097 | report-gen | generator report.json rapi
- R098 | knowledge-graph | relasi entitas terekam
- R099 | memory-tuner | tuning retention memory
- R100 | self-improve | retrospektif siklus swarm → perbaikan katalog
- R101 | perf-tuner | hot path kontrol plane cepat
- R102 | api-compat | backward compat endpoint terjaga
- R103 | shell-scripter | ops/*.sh solid & idempotent
- R104 | cron-auditor | audit redundansi job cron ekosistem

---
Total: **104 role** (≥100 sesuai mandat pemilik).
