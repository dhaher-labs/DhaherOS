# R10 — Event/Audit Log Audit (task 60w2-e, 2026-11-15)

Scope: READ-ONLY. Verifikasi append-only tabel `events` (src/db.ts insertEvent/listEvents/summarizeEvents + API /api/events) dan status retensi (lanjutan R05). Statistik db via sqlite URI mode=ro; nol perubahan db/src/PROGRESS.

## Hasil audit append-only
- Satu-satunya jalur tulis ke `events` = INSERT: src/db.ts:153 (insertEvent, mewarisi trace_id/attempt_id) dan src/gateway.ts:118 (event sistem task_id NULL). Grep `DELETE FROM events|UPDATE events|DROP/TRUNCATE` di src/+ops/ = **0 hasil**.
- db.ts hanya UPDATE `tasks`/`globals`; `ALTER TABLE events ADD COLUMN` (db.ts:411-412) murni migrasi skema, bukan mutasi baris → **append-only terverifikasi**.
- Jalur baca: listEvents (db.ts:163-191; WHERE param-bound, ORDER id ASC, LIMIT default 500), summarizeEvents (db.ts:194-220; agregat COUNT/MIN/MAX per type), API GET /api/events (index.ts:929-949; clamp limit ≤2000) + GET /api/events/summary (index.ts:923). Tidak ada endpoint mutasi events.
- Catatan: endpoint events tanpa auth/org-gate (localhost:3031) dan payload memuat goal/command — saran review akses (di luar tugas ini).

## Status retensi (verifikasi R05)
- events = 469 baris, rentang 2026-11-13T09:00Z → 2026-11-15T14:24Z. Distribusi bursty: 449 (11-13), 0 (11-14), 20 (11-15) → "~235/hari" R05 = rata-rata; puncak burst 449/hari, desain retensi harus pakai asumsi burst.
- Tanpa prune (grep retensi/prune = 0). Index events hanya task/type/trace — idx_events_ts (R05 Rec 1) belum diterapkan → scan kutoff 90d akan full-scan. db 0,4 MB; WAL 1,8 MB (belum checkpoint penuh, lihat R05).

## Rancangan kebijakan retensi arsip 90 hari (DOKUMEN SAJA — tidak diterapkan)
1. Kutoff `ts < now-90d`; estimasi live-table ≈ 21k baris (~85k/thn @235/hari; burst 449/hari → ~40k/thn worst-case) — masih aman utk SQLite, WAL terkendali via batch.
2. Prasyarat: PRAGMA integrity_check ok; tidak ada task state='running'; idx_events_ts diterapkan dulu (R05 Rec 1).
3. Ekspor dulu: listEvents rentang → JSONL `artifacts/events-archive/events-YYYY-MM.jsonl` (id, ts, task_id, type, payload, trace_id, attempt_id) + manifest COUNT & sha256.
4. Hapus kemudian: `DELETE FROM events WHERE ts < ?` dalam transaksi batch 500 baris (loop) saat scheduler idle; verifikasi COUNT sisa = total − ter-ekspor sebelum commit.
5. Jejak audit: setelah selesai, insertEvent sistem `retention_pruned` {cutoff, exported, deleted, manifest} — jejak append-only atas prune itu sendiri (ts=now, otomatis selamat dari kutoff).
6. Pemicu: perintah operator manual (script ops) atau hook scheduler idle — BUKAN cron eksternal; VACUUM opsional off-hours setelah prune besar (freelist bertambah pasca-delete).
7. Rollback: arsip JSONL = sumber restorasi; prinsip "arsip dulu, hapus kemudian" — ekspor gagal/partial = batal hapus.

## Kesimpulan
Append-only terjaga penuh (nol jalur hapus/update, API GET-only). Risiko = pertumbuhan tanpa prune + full-scan ts. Kebijakan 90 hari di atas siap diimplementasi lewat alur approve → implement → verify (di luar tugas R10).
