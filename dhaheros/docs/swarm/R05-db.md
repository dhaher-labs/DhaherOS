# R05 — DB Health Audit (task 60w1-e, 2026-11-15)

Scope: READ-ONLY via `sqlite3` URI mode=ro (python stdlib, sqlite3 CLI tidak terpasang). Tidak ada PRAGMA write/checkpoint/tuning; db daemon (bun src/index.ts, PID 4187) tidak disentuh.

## Lokasi & ukuran (src/paths.ts:10-12 → DATA_DIR=ROOT/data; src/db.ts:8 → data/dhaheros.db)
- `data/dhaheros.db` 409.600 B (~0,4 MB); `-wal` 1.804.592 B (~1,8 MB); `-shm` 32.768 B.
- page_size 4096 × page_count 107 = ~438 KB logis; freelist_count 0 (tanpa fragmentasi). Main-file mtime 2026-11-13, WAL mtime 2026-11-15 → WAL belum checkpoint penuh (catatan: WAL > main 4×; advisory, JANGAN di-checkpoint saat penulisan ini).

## Hasil integritas
- `PRAGMA integrity_check` = **ok**; `PRAGMA quick_check` = **ok**. `PRAGMA journal_mode` = **wal**.

## Data & tabel terbesar (19 tabel; total 586 baris)
- **events = 469 baris (80% dari total), payload 79.371 B → tabel terbesar.** tasks = 43 (31 succeeded, 7 failed, 3 cancelled, 1 uncertain, 1 planned; 2,2 KB); sisanya ≤13 baris (orgs 8, knowledge_sources 9, providers 12, dst.).
- Rentang events 2026-11-13T09:00Z → 2026-11-15T14:24Z (~2 hari, ~235 baris/hari; top: task_created 43, artifacts_written 42, task_running/task_started 42).

## Rekomendasi 1 — INDEX (rancangan, TIDAK diterapkan)
`CREATE INDEX IF NOT EXISTS idx_events_ts ON events(ts);`
Bukti: `listEvents`/`summarizeEvents` (src/db.ts:161-218) memfilter `ts >= ?`/`ts <= ?` dan dipanggil dari API src/index.ts:901,910; sqlite_master hanya punya idx_events_{task,type,trace} — tidak ada index ts, sehingga query rentang-waktu full-scan. Terapkan idempotent di blok migrasi db.ts (~L397-411); biaya: +1 index ≈ beberapa KB per ribu baris, write-path +1 update.

## Rekomendasi 2 — RETENSI events (rancangan, TIDAK diterapkan)
Arsip-lalu-hapus events lebih tua dari 90 hari (atau cap 100k baris): export JSONL ke `artifacts/` via summarize/listEvents, lalu `DELETE FROM events WHERE ts < ?` dalam transaksi batch (LIMIT ~500, loop) saat scheduler idle.
Bukti: events append-only dan tumbuh ~235 baris/hari (469 baris / 2 hari) tanpa pruning — grep `DELETE FROM events|retention|prune` di src/ = 0 hasil; tanpa tindakan, tabel terbesar ini tak berbatas dan membebani scan rentang-waktu + ukuran WAL.

## Kesimpulan
DB sehat (integrity ok, tanpa free-page bloat); risiko utama = pertumbuhan unbounded events + scan ts tanpa index. Semua temuan hasil baca read-only; nol perubahan pada db/src.
