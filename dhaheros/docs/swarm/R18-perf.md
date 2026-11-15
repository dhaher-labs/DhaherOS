# R18 — Perf Micro-Benchmark (read-only, run-60w4-c)

**Metode:** 50x `curl GET` per endpoint ke control plane `127.0.0.1:3031` (gateway :3032 = 401 tanpa token, dilewati). Tanpa POST, tanpa ubah kode. `%{time_total}` curl, total & rata-rata dihitung dari 50 sampel.

## Latency (50x, HTTP 200 semua)

| Endpoint | Total 50x | Rata-rata | Min | Max | Payload |
|---|---|---|---|---|---|
| `GET /api/tasks?limit=20` | 0.022545 s | 0.451 ms | 0.386 ms | 0.822 ms | 27,601 B |
| `GET /api/events?limit=20` | 0.025571 s | 0.511 ms | 0.378 ms | 1.290 ms | 8,195 B |

## Analisis query (src/db.ts)

- `listTasks()` (db.ts:104–106): `SELECT * FROM tasks ORDER BY created_at ASC, id ASC` — **TANPA LIMIT** (full-scan seluruh tabel). Handler `/api/tasks` (index.ts:588–594) memanggil `listTasks()`, filter `state` di JS, dan **mengabaikan `?limit=20`**: terbukti response `count: 38` (38 task, bukan 20) + payload 27.6 KB per request.
- `listEvents()` (db.ts:163–191): SQL memakai `LIMIT ?` (default 200, handler cap `min(limit,2000)` di index.ts:940) — `?limit=20` dihormati (response tepat 20 baris, id 1–20). Index `idx_events_task/type/trace` ada; `ORDER BY id ASC` = PK scan terurut, murah.

## Bottleneck kandidat

1. **`GET /api/tasks` full-scan + serialisasi seluruh tabel** — latensi O(n) terhadap jumlah task, payload membesar linear (saat ini 38 baris → 27.6 KB); tidak ada index `(created_at, id)` sehingga SQLite perlu temp-sort saat tabel tumbuh. Latensi sekarang masih sub-ms, risikonya skala.
2. **Filter state di JS setelah scan penuh** (index.ts:592–593) — worker poll `?state=planned` tetap memindai semua baris, bukan `WHERE state = ?` di SQL.
3. Minor: `db.query(sql)` re-prepare tiap panggilan (db.ts:105, 188) tanpa cache prepared statement.

## Rekomendasi (berbukti)

1. **Tambahkan LIMIT di `listTasks`** — `listTasks({ limit })` → `SELECT ... LIMIT ?` dengan cap seperti events (`Math.min(limit, 2000)`); bukti: `?limit=20` diabaikan, `count: 38` vs permintaan 20, payload 27.6 KB (db.ts:105, index.ts:592–594).
2. **Push-down filter state ke SQL + index `(created_at, id)`** — `WHERE state = ?` langsung di query dan `CREATE INDEX IF NOT EXISTS idx_tasks_created ON tasks(created_at, id)`; bukti: filter JS saat ini di index.ts:593 bekerja di atas hasil full-scan db.ts:105.

*Verifikasi ulang mudah: benchmark sama + cek `count` response ≤ limit.*
