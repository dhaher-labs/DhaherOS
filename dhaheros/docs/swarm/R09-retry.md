# R09 — Audit Retry & Rekonsiliasi Uncertain (DhaherOS)

Temuan (evidence = file:baris, tanpa ubah kode):

1. **TOCTOU dobel-eksekusi di transitionTo** — db.ts:366-382: state dibaca (getTask:372), divalidasi (377-381), lalu `UPDATE ... SET state` (382) TANPA `WHERE state=?`/transaksi. Dua claim/retry konkuren (worker.ts:244-251 claim, executor.ts:109 runTask) sama-sama baca `planned` → dua-duanya lolos → dobel `running` + dobel eksekusi proses.
2. **Dedup idempotency check-then-insert** — index.ts:319-323 cek `findTaskByIdempotencyKey`, insert baru di 379. Race dua POST key sama → keduanya null → insert kedua kena UNIQUE (db.ts:20) → exception tak tertangani → 500, bukan 200 idempoten.
3. **Key kosong lolos tanpa dedup** — index.ts:320 `if (idem)` skip utk `""`, tapi `idempotency_key: idem` (386) tetap disimpan → POST kedua dgn header kosong = UNIQUE violation 500. Tidak ada trim/normalisasi.
4. **Key collision tanpa cek body** — index.ts:322 mengembalikan task lama `idempotent:true` walau goal/command berbeda; tidak ada fingerprint payload → client salah kunci dapat task salah.
5. **bumpAttempt tidak atomik dgn transisi** — index.ts:501-502 & 546-547: `bumpAttempt` (db.ts:242-249) jalan sebelum `transitionTo`; bila transisi ditolak (407) attempt tetap naik tanpa retry nyata (inflasi), crash di antara keduanya → attempt≠state.
6. **Recovery boot melewatkan state hung** — db.ts:432-444 hanya `state='running'`→uncertain; task `hung` saat restart yatim (runs.get kosong, executor.ts:537-539 resume 409) → tidak pernah masuk jalur rekonsiliasi.
7. **Retry hilangkan mode execution=worker** — index.ts:508/553 selalu `void runTask(id)` inline; mode `execution` tidak persisten di tabel tasks (hanya event task_created, index.ts:401) → task worker yang gagal diretry dieksekusi inline control plane, bypass protokol claim/heartbeat/report.

Rekomendasi prioritas: (a) transitionTo jadi `UPDATE ... WHERE state=?` + cek changes/tx BEGIN IMMEDIATE (pola ala reserveGlobalBudget db.ts:264-303); (b) INSERT ... ON CONFLICT(idempotency_key) DO NOTHING + baca ulang utk dedup atomik; (c) bumpAttempt dipindah DALAM transisi sukses; (d) recoverRunningTasks ikutkan `hung`; (e) persist kolom `execution`.

Kesimpulan: jalur happy-path retry/reconcile aman (denied ter-audit, budget dicek index.ts:487/538), tapi 4 celah konkurensi (#1,#2,#5,#6) bisa menyebabkan dobel-eksekusi/attempt bocor di bawah beban atau restart.
