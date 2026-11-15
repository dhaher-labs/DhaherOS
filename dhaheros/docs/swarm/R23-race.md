# R23 — Race Audit Jalur Panas (read-only; db.ts + index.ts/worker.ts/executor.ts)

## ATOMIK (aman)
1. reserveGlobalBudget — check-and-set dalam `BEGIN IMMEDIATE` (db.ts:267–287); dua POST budget pas-pasan → tepat satu lolos.
2. bumpAttempt — inkremen single-statement `COALESCE(attempt,1)+1` (db.ts:243–246); return-nya bisa stale tapi baris selalu benar.
3. addRuntime level task — `UPDATE ... runtime_used_ms = COALESCE(...,0)+?` satu statement (db.ts:237).
4. releaseReservation/restoreReservation — pool update dalam BEGIN IMMEDIATE (db.ts:311–315, 333–337), floor-0.
5. insertEvent — pure append, id AUTOINCREMENT.

## RACE (berisiko) — pola read-modify-write / check-then-act TANPA BEGIN IMMEDIATE
R1. transitionTo: getTask (db.ts:372) → cek TRANSITIONS (377–381) → UPDATE state (382), tanpa transaksi. Pemicu: task selesai tepat di ambang hang — worker report `running→succeeded` (worker.ts:419) vs monitor `running→hung` (executor.ts:515); keduanya sah, tulisan terakhir menang → state akhir & event saling bertentangan. Juga claim vs cancel (worker.ts:244 vs executor.ts:406).
R2. addRuntime counter global: `prev=getGlobal(...)` lalu `setGlobal(prev+ms)` (db.ts:238–239) — lost update. Pemicu: dua task (worker report worker.ts:444 + inline executor.ts:199) selesai bersamaan → satu inkremen hilang → global_used undercount → cap AT-12 bisa terlampaui. Kontras: reserveGlobalBudget sendiri pakai BEGIN IMMEDIATE utk pola identik (komentar db.ts:251–254).
R3. create idempotency: cek `findTaskByIdempotencyKey` (index.ts:321–323) → insertTask (379) tanpa transaksi; UNIQUE idempotency_key (db.ts:20). Pemicu: dua POST key sama bersamaan → keduanya lolos cek, keduanya reserveGlobalBudget → insert ke-2 gagal UNIQUE (500) + reservasi pool bocor (tak pernah dilepas).
R4. retry/reconcile: cek budget `runtime_used_ms >= budget_sec` (index.ts:488–496, 539–545) → bumpAttempt → transitionTo, tanpa lock. Pemicu: dua POST /retry bersamaan → keduanya lolos cek → attempt naik 2× & eksekusi ganda.
R5. releaseReservation pre-check di luar tx: baca t.reserved_ms (db.ts:308–309) sebelum BEGIN IMMEDIATE (311); digandakan R1 (transisi terminal ganda) → pool terkurang 2×.

## Catatan mitigasi & saran
Nuansa: bun:sqlite sinkron — dalam SATU proses, R1/R2 tak bisa ter- interleave (tanpa await di antaranya); risiko nyata = multi-proses/koneksi ke db WAL yang sama (CLI/scheduler/server kedua) atau refactor yang menyisipkan await. Saran: bungkus transitionTo & addRuntime dengan BEGIN IMMEDIATE (pola sudah ada di db.ts:267); pindahkan pre-check release/restore ke dalam tx; insertTask pakai INSERT...RETURNING/konflik-aman utk idempotency. Prioritas: R2, R1, R3, R5, R4.
