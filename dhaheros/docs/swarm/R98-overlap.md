# R98 — Audit Overlap Cron Ekosistem (read-only, 2026-11-15, WIB)
Sumber: worklog.md (job 503852/503853/503819/503824/486084/523903-05/531804/531807), remote_registry.json §cron_map, PROGRESS.md, EVIDENCE.md (AT-RC-01).

## Inventaris — 12 job aktif (jumlah TIDAK diubah)
verify-5m; eval-15m; build-30m; swarm-30m (531804); tailscale-10m (523904, efektif 3x/hari — mandat pindah ke supervisor v4.1); git-guard-1h (523905, efektif 3x/hari); digest 08:30 (523903); orchestra-8h (531807, cap 3 run/hari); mirror-sync :30/jam (503853); deep-sync 03:30/15:30 (503852); repo-audit 1h (503819); orchestrator 1h (503824); guardian 09:00 (486084).

## Window overlap (job menumpuk di menit yang sama)
- :00 → verify+eval+build+swarm+tailscale = **5 job simultan**.
- :30 tiap jam → itu + mirror-sync = **6**; **03:30 & 15:30 → + deep-sync = 7** (delegasi sub-agent = terberat); 08:30 → + digest = 7; 09:00 → 6 (+ guardian).
- git-guard/orchestra dijadwalkan platform (3x/hari) → bisa mendarat di menit sama → puncak **8 job**.
- Semua menembak 1 control plane :3031 + 1 provider LLM; AT-RC-01: 2 POST paralel → 1×budget_exhausted (bukti limit konkurensi nyata).
- Bukti job lama: job 5/15m 503817/503822/503823/503820 DIHAPUS anti-abuse (worklog Task 27); cron baru dibatasi ~3x/hari (Task 53/60); insiden tabrakan pidfile keepalive (worklog L2035).
- Catatan jujur: string "model concurrency limit exceeded" tidak ada di repo — itu log platform job lama (di luar my-project), dirujuk sesuai brief.

## Rancangan stagger — offset menit, interval & jumlah tetap
| job | offset | tembak (WIB) | kelas |
|---|---|---|---|
| verify-5m | +1 | :01,:06,…,:56 | light |
| eval-15m | +4 | :04/:19/:34/:49 | heavy |
| build-30m | +9 | :09/:39 | heavy |
| swarm-30m | +29 | :29/:59 | heavy |
| tailscale-10m | +12 | :12/:22/:32/:42/:52 | light |
| repo-audit / git-guard / orchestrator / mirror-sync (1h) | +14 / +48 / +54 / +58 | :14 / :48 / :54 / :58 | light |
| guardian 09:00 / digest 08:30 | +10 / +37 | 09:10 / 08:37 | light |
| deep-sync | +44 | 03:44/15:44 | heavy |
| orchestra-8h | +24 | 3 run/hari @ :24 | heavy |
Hasil: ≤1 job/menit; heavy (eval/build/swarm/deep-sync/orchestra/orchestrator) menembak tiap 5 mnt bergantian (:04,:09,:19,:24,:29,:34,:39,:44,:49,:54,:59) → heavy↔heavy ≥5 mnt terverifikasi pairwise.
Implementasi: ubah menit start saja (owner-gated), tanpa tambah/hapus job; dedup idempotency + kill-switch scheduler.ts tetap jaring pengaman.
R98 read-only: file ini satu-satunya artefak; tidak ada cron/kode/PROGRESS/worklog/ROLE_MATRIX/EVIDENCE yang diubah.
