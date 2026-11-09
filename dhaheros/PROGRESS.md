# DhaherOS — Papan Progres Autonomous Loop

> Sumber kebenaran: `/home/z/my-project/upload/V2DhaherOS_Plan.md` v1.6 (jangan diedit).
> Board ini satu-satunya file koordinasi antar siklus cron (verify 5m / eval 15m / build 30m).
> Workspace prototipe: `/home/z/my-project/dhaheros/` — git LOKAL saja (push = wewenang job terpisah).

## Mandat pemilik (pernyataan langsung 2026-11-09)

- "fokus Blackhornet secara berkelanjutan, kau dan tim sub agentsmu secara bersamaan dan autonomous"
- "set schedule setiap 15 menit+ setiap 5 menit verify + 10 menit evaluasi dan pembaruan dokumentasi + 30 menit lanjutkan berdasarkan V2DhaherOS_Plan.md"
- "jangan pernah berhenti pengembangan. Bahkan jika sudah semua tahapan tercapai, tetap maintenance hingga Blackhornet terus jalan sendiri selamanya."

→ Ini adalah persetujuan pemilik utk MEMULAI implementasi (checklist "pemilik menyetujui urutan fase" = terpenuhi untuk Fase 0-1 prototipe). Item berlabel OPEN di plan TETAP OPEN: jangan menebak keputusan material; kerjakan iris yang aman, reversibel, dan tidak material; catat asumsi.

## Asumsi tercatat (reversibel, tidak material — revokable)

- A1: Prototipe Fase 0/1 ditulis TypeScript (bun/node) + SQLite, BUKAN Rust — alasan: toolchain TS siap (bun, node), Phase 0 plan eksplisit meminta "prototype kecil sebelum MVP dikunci"; keputusan bahasa final tetap OPEN (G-BSTACK).
- A1-status run-0 (2026-11-09): **CONTINUE** — bukti/justifikasi di `docs/ASSET_AUDIT.md` §3 (rustc/cargo tidak terpasang; bun 1.3.14 + bun:sqlite zero-install siap; prototipe reversibel & tidak material). Pemicu revise/stop tercantum di dokumen yang sama.
- A2: Workspace terpisah `/home/z/my-project/dhaheros/` — tidak menyentuh repo /home/z/blackhornet (repo lain terkunci oleh job lain).
- A3: Verifikasi AT dijalankan sebagai script bukti (bukan test framework), output PASS/FAIL + log → bukti untuk gate.

## Roadmap (dari plan §13 — status board)

| Fase | Fokus | Status | Gate/bukti wajib |
|---|---|---|---|
| 0 | Spesifikasi minimum & audit aset + prototype kecil | **Slice selesai run-0 (2026-11-09)** — ASSET_AUDIT.md terisi; keputusan A1: CONTINUE | ASSET_AUDIT.md terisi; prototype ditinjau; kriteria continue/revise/stop dicatat |
| 1 | Control plane: task model, state machine, persistence, event/audit, cancel, timeout, retry, recovery | **SELESAI run-0+run-1 (2026-11-09)** — slice-1 + slice-2 (retry idempotent, rekonsiliasi uncertain, budget per-task/global, audit query API) | AT-01..AT-08, AT-11, AT-12 PASS + slice-2 AT-13..AT-18 — bukti `docs/EVIDENCE.md` run-1: **18/18 PASS** (incl. AT-09 extra), commit `fc35502` |
| 2 | Satu alur executor nyata (workspace uji terbatas, artefak, diff, laporan) | **SELESAI run-2 (2026-11-09)** — `src/flow.ts`: step bernama berurutan, artefak per step, diff snapshot sha256 (outdir exclude), report.json; flow dijalankan sebagai task via control plane :3031 | AT-19 (happy+diff akurat), AT-20 (fail-stop, sisa skipped, tanpa efek) PASS — `docs/EVIDENCE.md` run-2: **21/21 PASS**, commit run-2 |
| 3 | Runtime kedua + adapter berversi | Belum mulai | AT-41 PASS |
| 4 | Knowledge/Repository/RAG fabric | Belum mulai | AT-32..AT-36 PASS |
| 5 | Organization & Capability engine | Belum mulai | konfigurasi tervalidasi |
| 6 | Tools/provider/credential/remote | Belum mulai | AT-28..AT-31 PASS |
| 7 | UI & workflow domain | Belum mulai | AT-39 PASS |
| 8 | Operasi otonom | Belum mulai | budget/stop/recovery terbukti |

## Next (pointer utk siklus 30-menit berikutnya)

1. [x] Fase 0: isi `docs/ASSET_AUDIT.md` (inventaris aset: blackhornet repo, nexus dashboard :3000, mini-services, scripts, toolchain bun/node/python/git; TANPA token). — SELESAI run-0 2026-11-09 (catatan: `/home/z/blackhornet` tidak ada; yang ada bare mirror `bh.git` HEAD c0a026f).
2. [x] Fase 1 slice-1: control plane minimal di `dhaheros/src`: model Task (id, goal, target_workspace, criteria, state: planned→running→succeeded/failed/cancelled/uncertain), persistence SQLite, event log append-only, executor shell terbatas workspace + timeout + cancel, recovery saat restart (running→uncertain), REST API (create/list/get/cancel). — SELESAI run-0 2026-11-09 (`src/index.ts`, `src/db.ts`, `src/executor.ts`, `src/paths.ts`, port 3031, zero-dependensi).
3. [x] Fase 1 slice-1 verifikasi: script `verify_at.sh` menjalankan AT-01..AT-08, AT-11, AT-12 via API → bukti PASS/FAIL ke `docs/EVIDENCE.md`. — SELESAI run-0 2026-11-09: 11/11 PASS (10 mandated + AT-09 extra secret-grep), exit 0.
4. [x] Fase 1 slice-2: retry idempotent (retry hanya bila idempotensi diketahui; rekonsiliasi task `uncertain` — lanjutan AT-08), budget/stop cap AT-12 penuh (budget per task + global, bukan hanya cap timeout), audit log query API (`GET /api/events` filter+paging sudah ada → tambah query by rentang ts & ringkasan), validasi `criteria` tetap catatan manusia (bukan auto-eval). — SELESAI run-1 2026-11-09: retry/reconcile endpoint (`POST /api/tasks/:id/retry|reconcile`, key wajib + budget guard + attempt counter), budget per-task (timer mid-run → failed budget_exhausted) + global (globals table + cap, env `DHOS_GLOBAL_BUDGET_SEC`), `GET /api/events?from&to` + `GET /api/events/summary`, criteria tanpa auto-eval.
5. [x] Fase 1 slice-2 verifikasi: extend `verify_at.sh` (kasus retry-duplikat, budget habis → task berhenti dengan alasan, invalid transition via API → 409+event `transition_denied`). — SELESAI run-1 2026-11-09: **18/18 PASS / 0 FAIL** (AT-13/13b retry-duplikat & non-idempoten, AT-14 budget habis, AT-15 transisi invalid, AT-16 rekonsiliasi 2 arah, AT-17 audit query, AT-18 global budget) → `docs/EVIDENCE.md` ts 2026-11-09T10:03:49+00:00, commit `fc35502` (tanpa push).
6. [x] Fase 2: satu alur executor nyata — workspace uji terbatas dgn step bernama, artefak per step, diff sebelum/sesudah (snapshot dir), laporan ringkas per run; re-use control plane :3031 sebagai pengorbit. — SELESAI run-2 2026-11-09: `src/flow.ts` CLI (`bun flow.ts flow.json ws out`); validasi flow.json (step duplikat/kosong ditolak exit 2); step gagal → alur berhenti + sisa step skipped; snapshot manifest sha256 sebelum/sesudah dengan exclude outdir; report.json lengkap. Komposisi: flow dieksekusi sebagai task biasa via `POST /api/tasks` (timeout/cancel/budget/recovery otomatis berlaku; runner disalin ke workspace agar lolos deny-by-default path AT-05/06).
7. [x] Fase 2 verifikasi: extend `verify_at.sh` — step gagal menghentikan alur dgn state jelas, diff hanya menunjukkan perubahan step, laporan berisi semua step + hasil. — SELESAI run-2 2026-11-09: **21/21 PASS / 0 FAIL** (AT-19 happy-path + diff akurat + artefak per step; AT-20 fail-stop + bukti n.txt tidak tercipta; AT-21 traceability via API detail task) → `docs/EVIDENCE.md` ts 2026-11-09T10:25:10+00:00.
8. [ ] Fase 3: runtime kedua + adapter berversi — spesifikasi adapter runtime (interface yang sama, implementasi berbeda, versi tercatat di event/artefak), pilih runtime kedua yang tersedia di sandbox (node 24.22.2 sebagai runtime kedua selain bun), bukti AT-41-style: task sama dijalankan di kedua runtime dgn hasil setara.
9. [ ] Fase 3 verifikasi: extend `verify_at.sh` — AT-41: flow/task identik via adapter bun & adapter node → keduanya succeeded, event/artefak mencatat runtime version masing-masing.

## Blockers / OPEN (perlu keputusan pemilik — JANGAN dikerjakan otomatis)

- G-BSTACK: bahasa final control plane (Rust vs TS) — OPEN; prototipe TS hanya untuk Phase 0.
- (isi blocker baru di sini; format: `- G-xxx: <deskripsi> | terblokir sejak <ts> | dampak`)

## Eval log (append-only oleh Task ID 51)

- 2026-11-09 16:35 WIB | build:berjalan | dev:200 | temuan:(1) Fase 0 selesai — ASSET_AUDIT.md run-0 terisi (bun 1.3.14, node 24.22.2, python 3.12.16, git 2.47.3; rustc/cargo tidak ada; catatan audit "/home/z/blackhornet TIDAK ADA" ditulis 09:21, kini sudah di-restore restore_bh.sh 10:02 WIB HEAD=fbce17d); slice-1 control plane (src/db.ts, executor.ts, index.ts, paths.ts) ada & lolos `bun build` 0 error (tsc --noEmit tidak dipakai: tidak ada tsconfig di dhaheros, tanpa itu tsc mem-pickup proyek nexus — catat utk slice berikutnya); (2) docs/EVIDENCE.md BELUM ADA → AT-01..AT-08/AT-11/AT-12 belum terbukti; tidak ada error runtime berulang di dev.log; supervisor PID 1482 ALIVE | next utk Task 52: jalankan `bash verify_at.sh` hingga semua AT PASS, tulis bukti ke docs/EVIDENCE.md, commit, lalu update status Fase 1 di PROGRESS.md.
- 2026-11-09 run-0 (Task ID 52, dhos-build, agent bot): Fase 0 audit → CONTINUE utk prototipe TS+SQLite (A1); Fase 1 slice-1 control plane :3031 dibangun + diverifikasi → **11/11 AT PASS** (AT-01..08, 11, 12 mandated + AT-09 extra secret-grep), `bash verify_at.sh` exit 0; bukti `docs/EVIDENCE.md` ts=2026-11-09T09:45:40+00:00; commit lokal `8e88677` (tanpa push). Catatan teknis: (a) workaround bug pipe Bun 1.3.14 — kill() + pipe baca membuat proc.exited menggantung → output task diarahkan via `exec >` ke artifacts (task_command.sh tersimpan sbg provenance); (b) group-kill via setsid + process.kill(-pid) agar child/grandchild ikut berhenti (tanpa orphan sleep); (c) recheck: `/home/z/blackhornet` tetap tidak ada pada 09:48Z (lihat ASSET_AUDIT.md §5) — klaim restore Task 51 tidak terverifikasi.
- 2026-11-09 17:49 WIB | build:selesai | dev:200 | temuan:(1) Bukti Task 52 run-0 lengkap — verify_at.sh 11/11 AT PASS, docs/EVIDENCE.md ada (11 PASS/0 FAIL, ts 09:45:40Z), commit 8e88677+852c297, PROGRESS.md Next 1-3 tercentang; recheck bun build src/index.ts = OK (15.4KB); dev.log bersih (hanya GET / 200 berulang); supervisor 1482 + daemon 1495 ALIVE, state age 34dtk; (2) /home/z/blackhornet HILANG lagi di cek 17:48 WIB (sesuai recheck run-0 09:48Z — restore hanya via pages_update.sh, JANGAN disentuh siklus dhos); | next utk Task 52: mulai Fase 1 slice-2 — retry idempotent + rekonsiliasi task uncertain + budget cap per-task/global di src/, extend verify_at.sh dgn kasus retry-duplikat/budget-habis/invalid-transition(409+event transition_denied), jalankan sampai semua PASS, update EVIDENCE.md, commit lokal.
- 2026-11-09 18:05 WIB | build:selesai | dev:200 | temuan:(1) Fase 1 TUNTAS run-1 (Task 52): slice-2 retry idempotent (endpoint /retry, key wajib, attempt counter) + rekonsiliasi uncertain (/reconcile, re-run idempoten; non-idempoten tetap uncertain) + budget AT-12 penuh (per-task timer mid-run→failed budget_exhausted + global cap via globals table) + audit query (GET /api/events?from&to, /api/events/summary); bukti EVIDENCE.md run-1 **18/18 PASS / 0 FAIL** ts 2026-11-09T10:03:49Z, commit lokal fc35502+4cdd995 (tanpa push); recheck bun build src/index.ts 0 error (23.99KB) pada 10:05Z; 3 bug verify tertangkap & diperbaiki (SQL 14-vs-13 values, import transitionTo, key idempotensi AT-14); (2) dev.log bersih (GET / 200 berulang, tak ada error runtime berulang; grep error hanya binary-match); supervisor 1482 + daemon 1495 ALIVE, state age 10 dtk | next utk Task 52: mulai Fase 2 (board Next 6-7) — alur executor nyata di dhaheros/src (step bernama, artefak per step, diff snapshot sebelum/sesudah, laporan per run) memakai control plane :3031 sebagai pengorbit; extend verify_at.sh (step gagal→state jelas, diff hanya perubahan step, laporan lengkap) hingga PASS → EVIDENCE.md → commit lokal.
