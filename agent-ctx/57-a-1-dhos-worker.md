# Work Record — Task 57-a-1 dhos-worker (run-37)

Fase 9 SLICE-1a: PROTOKOL KERJASAMA AGENT OTONOM (worker only).
Mandat pemilik 2026-11-11: "DhaherOS kembangkan dirinya sendiri... dan kerjasama
kalian secara otonom". Eksekusi di /home/z/my-project/dhaheros/ (git LOKAL, tanpa push).

## Kondisi awal (pasca run-57-a TIMEOUT)
- `git status --porcelain` + `git log --oneline -3` → board item 47 masih [ ].
- File tak-commit dari run sebelumnya DITINJAU (pertahankan yang berguna):
  - `src/worker.ts` (690 baris, setengah jadi) → DIPERTAHANKAN + DIPERBAIKI (lihat bawah).
  - `src/index.ts` (modified) → routing claim/heartbeat/report + `?state=` filter +
    `execution:"worker"` sudah ter-wire → dipertahankan.
  - `src/gateway.ts` + `ops/start_daemon.sh` (+ .daemon.pid/.daemon.stop) → DI LUAR
    SCOPE slice-1a; dibiarkan untracked/tak-commit, tidak disentuh (menyusul 1b/1c).
  - `verify_at.sh` (modified) → AT-WK ada + AT-GW prematur → DIPERBAIKI.
- `ops/stop_safely.sh` diff run-36 (daemon touch) → di-RESET ke HEAD (daemon bukan scope 1a).

## Yang dibangun (scope ketat worker)
1. Endpoint (index.ts + src/worker.ts, pola rute ada):
   - POST /api/tasks/:id/claim — body {worker_id, seat, capability_context{org,subject,
     capability}}: gate capability REUSE org.ts (validateCapabilityContext — sama dengan
     POST /api/tasks) + seat wajib terdaftar di runtimes/blackhornet/seats.json dan
     capability seat = capability diklaim + task wajib menyandikan capability_context
     yang cocok (org+capability). Deny → 403 + event worker_denied (reason) TANPA
     transisi. Task harus state=planned → running + tasks.worker_id tersimpan + event
     worker_claimed (task_id, worker_id, seat, capability). Claim dari state lain →
     409 transition_denied (pola AT-15, via db.transitionTo).
   - POST /api/tasks/:id/heartbeat — hanya worker pemilik claim + state running →
     event worker_heartbeat + update kolom tasks.last_heartbeat (kolom nullable baru
     di tasks — migrasi ringan ala db.ts; plus last_seen_at di task_workers).
   - POST /api/tasks/:id/report — body {worker_id, exit_code, notes?, artifacts?,
     duration_ms?, timed_out?}; hanya worker pemilik; transisi running→succeeded
     (exit 0) / failed (selainnya) + event worker_reported (+notes); report ganda 409;
     artefak: nama sederhana (whitelist charset) → artifacts/<task_id>/ (pola
     executor.ts), bentuk path wajib resolve di dalam workspace task / artifacts task
     (deny-by-default paths.isInside → 403 worker_reported_denied TANPA transisi);
     runtime diakumulasi ke budget AT-12 dari wall-clock SERVER claim→report.
2. db.ts: kolom nullable `worker_id`, `last_heartbeat` di tasks (CREATE TABLE + blok
   migrasi ALTER — pola db.ts yang sudah ada) + field TaskRow.
3. CLI src/worker.ts: `bun src/worker.ts --server http://127.0.0.1:3031 --seat executor
   --worker-id w-1 --org <org> --subject <subject> [--poll 2] [--heartbeat 5] [--once]
   [--max-wait 30]` — baca seats.json (11 seat → capability), GET /api/tasks?state=
   planned, pilih task dgn capability_context cocok, claim, eksekusi command di
   workspace task (pola executor.ts: wrapper exec-redirect ke artifacts/<id>/, env
   child bersih PATH/HOME, setsid + timeout→SIGKILL group, meta.json), heartbeat
   berkala selama running, report hasil, exit (--once) / loop poll.
4. verify_at.sh: preflight bind-retry :3031 (tunggu 60 dtk, retry maks 3 — anti bentrok
   cron verify); AT-WK-01 (claim valid: planned→running, worker_claimed ter-audit,
   tasks.worker_id tersimpan, heartbeat→last_heartbeat terisi, claim ganda 409
   transition_denied, report→succeeded); AT-WK-02 (end-to-end CLI --once: create task
   echo via API → worker eksekusi → succeeded + artefak + worker_reported +
   out.txt tervalidasi); AT-WK-03 (3×403 worker_denied: seat researcher tanpa
   flow.run / subject w-read tanpa capability [gate org.ts] / seat tak terdaftar;
   state tetap planned, 0 worker_claimed). AT-GW dihapus dari script (slice-1b —
   menyusul) sehingga total TEPAT 57+3 = 60 AT; teks EVIDENCE disinkronkan.

## Hasil / bukti
- `bash verify_at.sh` → **60 PASS / 0 FAIL** (57 AT lama UTUH + AT-WK-01..03).
- `ops/stop_safely.sh` (di-reset ke HEAD) → **7/7 PASS** (AT-OS-07 nested verify 60 AT).
- Compile: `bun build` seluruh 17 file src/*.ts → **0 error** (incl. gateway.ts yang
  untracked — hanya compile, tidak di-commit).
- Commit lokal: "fase9 1a: worker protocol (AT-WK 3/3, total 60 AT PASS)" — TANPA push.
- Docs: RUNBOOK §7c (kontrak endpoint + cara jalanin CLI), MAINTENANCE_LOG bullet
  run-37, PROGRESS item-47 note "1a worker SELESAI run-37; gateway+daemon menyusul"
  (item tetap [ ]), worklog 1 baris.

## Batasan dipatuhi
- Tanpa push / tanpa echo token / tanpa membuat cron; zero-egress (server & CLI
  default 127.0.0.1); /home/z/my-project/DhaherOS TIDAK disentuh; gateway.ts/daemon
  TIDAK di-commit dan TIDAK dimodifikasi; perilaku 57 AT lama tidak berubah
  (bukti: 60/60 PASS setelah perubahan).

## Sisa scope item-47 (untuk agent berikutnya)
- Slice-1b: gateway zero-egress (src/gateway.ts sudah ada draft untracked — tinjau,
  uji AT-GW, commit; token REFERENCE via tabel secrets).
- Slice-1c: daemon supervisor (ops/start_daemon.sh draft untracked + kill-switch
  kompatibel stop_safely.sh — perlu touch .daemon.stop di preflight dua script saat
  slice tsb dieksekusi).
- Catatan: run-35/36 (maintenance siklus + run-36 yang timeout) TIDAK sempat
  tercatat di MAINTENANCE_LOG — hanya run-37 yang dicatat sesuai mandat ini.
