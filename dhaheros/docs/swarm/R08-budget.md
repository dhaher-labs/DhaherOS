# R08 — Audit Atomisitas Budget (60w2-c)

Bukti: src/db.ts, src/executor.ts, src/index.ts, src/worker.ts. Probe read-only: pool=0, used=82.339ms, 0 reservasi bocor di data hidup (data/dhaheros.db, mode ro).

## Yang sudah atomik (OK)
1. `reserveGlobalBudget` db.ts:264-303 — BEGIN IMMEDIATE + cek `used+reserved+reserve <= cap` (:276) + COMMIT; dua POST bersamaan → tepat satu menang. Benar.
2. PAUSE/hang: `pauseTimers`/`resumeTimers` executor.ts:37-63 mengubah deadline absolut→relatif; waktu hang tak dibakar (:190-199, `wallMs - hungTotalMs`); SIGSTOP→transitionTo sinkron tanpa await → tak bisa diselingi budget/timeout kill. Benar.

## Temuan race / celah (ranked)
3. [MED-latent] `addRuntime` db.ts:236-240 — update global `runtime_used_ms` pola read-then-set TANPA BEGIN IMMEDIATE (kontras dgn :267). Aman hanya karena gateway proses tunggal sinkron; `worker.ts` CLI juga membuka file DB yg sama (import db.ts, worker.ts:38) → penulis proses kedua bisa lost-update → used undershoot → reservasi over-admit → double-spend budget global. Fix: bungkus dgn BEGIN IMMEDIATE.
4. [LOW] Bocor reservasi saat create gagal: reserve sukses (index.ts:364) → `insertTask` :379 bisa throw (idempotency_key UNIQUE, db.ts:20) TANPA rollback pool → `budget_reserved_ms` naik permanen tanpa baris task → false `budget_exhausted`. Fix: try/catch rollback, atau insert+reserve dalam 1 transaksi.
5. [LOW] `transitionTo` db.ts:372-382 — read state :372, UPDATE :382 tanpa guard `WHERE state=?` (last-writer-wins); hook release/restore (:385-390) jalan di transaksi TERPISAH setelah UPDATE state → crash di antara keduanya meninggalkan task terminal dgn `reserved_ms>0`; tidak ada sweep reconcile utk membersihkan (release/restore hanya lewat transisi). Fix: UPDATE dgn state-guard + gabung hook dlm 1 IMMEDIATE txn.
6. [LOW-latent] `restoreReservation` db.ts:328-331 — guard `reserved_ms>0 → return` dibaca DI LUAR txn; retry+reconcile serentak (multi-proses) dobel-add `budget_sec*1000` → over-reservasi (budget denial, bukan double-spend). Pindahkan guard ke dalam txn.
7. [BY-DESIGN] Task tanpa budget_sec (db.ts:271-273) hanya dicek saat create (`used>=cap`); N task unbudgeted konkuren menambah runtime saat finish (executor.ts:199 / worker.ts:444) → used global bisa melewati cap sebesar total runtime paralel. Disadari komentar :255 "semantik lama", tapi tetap vektor over-spend global.
8. [MINOR] Hang vs kill sudah berths: requestHang bisa SIGSTOP proses yg sudah di-kill budgetTimer → hungTotalMs dikecualikan → billed < aktual (under-billing, konservatif). resumeTimers grace `Math.max(250,tRel)` (executor.ts:54,61) memberi ≥250ms ekstra saat deadline lewat saat hang. Sanding saja.

## Kesimpulan
Tidak ada double-spend aktif di kondisi sekarang (single-proses Bun sinkron + BEGIN IMMEDIATE pada reserve). Titik lemah terbesar: inkonsistensi disiplin transaksi di `addRuntime` (:236) dan hook reservasi post-transisi (:385-390) yang menjadi race nyata begitu ada penulis DB kedua / crash di tengah transisi. Rekomendasi (tanpa edit kode di audit ini): (a) IMMEDIATE-kan addRuntime, (b) rollback reservasi gagal-create, (c) sweep reservasi task terminal, (d) state-guard di UPDATE transitionTo.
