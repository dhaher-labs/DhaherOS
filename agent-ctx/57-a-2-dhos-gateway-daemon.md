# Work Record — Task 57-a-2 dhos-gateway-daemon (run-38)

Fase 9 SLICE-1b (GATEWAY) + SLICE-1c (DAEMON) — lanjutan item-47 pasca 57-a-1
(worker protocol SELESAI, commit 7092e16, verify 60/60). Eksekusi di
/home/z/my-project/dhaheros/ (git LOKAL, tanpa push). Prinsip: JANGAN ubah hasil
slice-1a yang sudah PASS.

## Titik awal
- git log: 7092e16 (fase9 1a) di atas; draft untracked tersisa: `src/gateway.ts`
  (247 baris, dari run-36 yang timeout) + `ops/start_daemon.sh` (+ .daemon.pid/
  .daemon.stop/daemon_health.log sisa eksperimen).

## Slice-1b — GATEWAY (src/gateway.ts): tinjau draf → keputusan
- Draft SUDAH solid: bind 127.0.0.1:3032 only, upstream wajib loopback (else tidak
  start), token dibaca dari tabel secrets per-request (REFERENCE), timingSafeEqual,
  token bucket per-IP, /gateway/health, forward /api/* stream + status asli,
  non-/api 404, audit event via:"gateway" ke tabel events sama (handle SQLite
  sendiri + WAL + busy_timeout, multi-proses aman).
- DIPERBAIKI/DITAMBAH: (1) flag `--target` sesuai spesifikasi (alias `--upstream`
  dipertahankan); (2) env override rate/burst: DHOS_GATEWAY_RATE_PER_MIN /
  DHOS_GATEWAY_BURST (default 60/60); (3) import process rapi di atas.
- Provisioning token: REUSE POST /api/secrets yang sudah ada (opsi eksplisit di
  mandat; audit event `secret_set` dari control plane) — TIDAK ada endpoint baru,
  index.ts TIDAK disentuh (slice-1a utuh). Gateway tidak pernah men-log/echo nilai.
- ops/.daemon.pid/.daemon.stop lama → dibersihkan via skenario stop_daemon.

## Slice-1c — DAEMON
- `ops/start_daemon.sh` (draft ditinjau + diperbaiki):
  - FIX deadlock: draft menolak start bila ops/.daemon.stop ada dan TIDAK ADA yang
    me-rm file tsb → sekarang rm -f .daemon.stop saat start sah (sesuai mandat),
    setelah no-op check (supervisor sudah jalan → stopfile TIDAK di-rm).
  - Health beat tiap siklus ke ops/daemon_health.log (ts + code), bukan hanya FAIL;
    kill-switch dicek paling awal tiap iterasi → exit bersih + rm pidfile (trap).
  - Restart 3× gagal: kill TERM→KILL + fuser -k -9 3031 fallback (menutup kasus
    adopt) + setsid ulang; INTERVAL env override (DHOS_DAEMON_INTERVAL, default 30).
- `ops/stop_daemon.sh` (BARU): touch .daemon.stop → kill supervisor → kill CP anak
  → fuser -k fallback → VERIFIKASI :3031 bebas (exit 1 bila masih hidup) → rm
  pidfile.
- Integrasi (minimal, tanpa ubah skenario): stop_safely.sh + verify_at.sh touch
  ops/.daemon.stop paling awal (daemon tak pernah resurrect :3031 saat stop/verify
  fresh-db).

## Verify
- verify_at.sh: AT-GW-01..03 ditambahkan kembali (section sebelum shutdown; token
  di-provision via POST /api/secrets sebelum gateway start):
  - AT-GW-01: token valid → proxied 200 (body = events[]+count control plane).
  - AT-GW-02: salah/tanpa token → 2×401 + gateway_denied; event non-gateway
    tidak bertambah (N x → x) = upstream tak tersentuh.
  - AT-GW-03: 70 request → 58×200 + 12×429 + gateway_rate_limited ter-audit;
    setelah window (bucket refill ~3 dtk) → proxied 200 lagi.
  - EVIDENCE.md generator: 63 AT + bullet slice-1b+1c.
- Hasil: **63 PASS / 0 FAIL** (60 slice-1a + AT-GW 3) → EVIDENCE regen.
- stop_safely.sh: **7/7 PASS** (AT-OS-07 nested verify 63 AT) — dengan touch
  .daemon.stop baru.
- AT-DM-01 (manual, di luar 63 AT sesuai mandat): start_daemon → beat code=200
  → kill -9 CP → FAIL 1/3, 2/3, 3/3 → RESTART → health pulih (pid baru 14536) →
  kill-switch touch → supervisor exit bersih (pidfile rm trap, tanpa resurrect) →
  stop_daemon → :3031 bebas + pidfile bersih. Bukti: ops/daemon_health.log.
- Compile: bun build 17 file src/*.ts → 0 error.

## Dok & commit
- RUNBOOK §7c + §7c.1 (gateway: start/stop, token, rate limit) + §7c.2 (daemon).
- PROGRESS: item 47 → [x] (ringkasan bukti 1a+1b+1c) + item 48 BARU (maintenance
  run-38 + backlog slice-2: multi-seat collaboration, worker pool, UI Workers tab).
- MAINTENANCE_LOG bullet run-38; worklog 1 baris.
- Commit lokal: "fase9 1b+1c: gateway + daemon (63 AT PASS)" — TANPA push.

## Batasan dipatuhi
- Tanpa push/echo token/cron; zero-egress (gateway bind 127.0.0.1, upstream
  loopback-only); /home/z/my-project/DhaherOS tidak disentuh; 57 AT lama + 3 AT-WK
  tetap PASS (63/63); port konflik → bind-retry 60 dtk × 3 sudah ada di preflight;
  hasil slice-1a tidak diubah (src/worker.ts, src/db.ts, endpoint claim/heartbeat/
  report, AT-WK section — semua utuh).

## Sisa backlog (item 48 — untuk agent berikutnya)
- Maintenance siklus run-38: rotasi verify 63 AT / stop_safely.
- Fase 9 slice-2: multi-seat collaboration end-to-end via scheduler + worker pool
  + UI Workers tab (keputusan kecil, iris aman).
- Catatan state: daemon ditinggal STOPPED dengan ops/.daemon.stop terpasang
  (default aman — start_daemon.sh me-rm otomatis saat start sah).
