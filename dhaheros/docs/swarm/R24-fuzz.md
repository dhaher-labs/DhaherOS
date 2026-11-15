# R24 — Fuzz ringan endpoint read-only + POST aman (DhaherOS)

Target: control plane :3031 (`bun src/index.ts`, live saat fuzz) — 2026-11-15T14:45Z.
Metode: curl ringan, 9 kasus, rate rendah; semua POST sengaja TANPA field `command` → dijamin 400, tidak pernah membuat/eksekusi task.

| # | Input | Status | Catatan |
|---|-------|--------|---------|
| 1 | GET /api/tasks?limit=999999 | 200 | param limit diabaikan endpoint (kembali semua 43 task) — sanitasi non-pakai, tidak crash |
| 2 | GET /api/tasks?limit=-1 | 200 | idem — respons normal, tanpa error |
| 3 | GET /api/tasks?limit=abc | 200 | idem — tanpa 500/stacktrace |
| 4 | GET /api/events?limit=999999 | 200 | diklem ≤2000 di listEvents → count 453 (semua event) — aman |
| 5 | GET /api/events?limit=-1 | 200 | invalid → fallback default 200 (count 200) — aman |
| 6 | GET /api/events?limit=abc | 200 | NaN → fallback default 200 — aman |
| 7 | POST /api/tasks goal=10KB ("A"×10240) | 400 | `command wajib (string)`; 0 task dibuat; goal sendiri belum ada cap panjang (lolos cek goal) |
| 8 | POST /api/tasks goal=unicode (emoji/RTL/zero-width) | 400 | `command wajib (string)`; JSON unicode di-parse bersih |
| 9 | POST /api/tasks goal=null | 400 | `goal wajib (string)`; validasi tipe string bekerja |
| — | GET /api/events?limit=1 (health probe) | 200→200 | :3031 tetap 200 sebelum & sesudah fuzz |

Verifikasi pasca: :3031 tetap 200; 0 task baru dibuat (total task tetap 43, query SQLite read-only); tidak ada event 500/task_denied dari fuzz; proses CP tidak mati oleh fuzz.
Catatan :3032 gateway: naik-turun di window uji (pid 10879→22037→down; CP ganti pid 22086→23633) — dipicu stop/start supervisor + kill-switch oleh aktor lain (ops/daemon_health.log 14:42–14:46), BUKAN dampak fuzz (semua request fuzz dapat respons bersih).
Observasi (kode TIDAK diedit sesuai batasan): `createTask` belum membatasi panjang `goal` (hanya `command` >4000 yang ditolak) dan GET /api/tasks mengabaikan `limit` — sarankan cap goal + validasi/klem limit eksplisit.
Status: ROBUST — semua fuzz ditolak/disantasi bersih (200-terklamp / 400 validasi), tanpa crash, tanpa leak (tidak ada secret/token disentuh).
