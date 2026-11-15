# R06 — Audit State-Machine Task (DhaherOS) — task 60w2-a

Sumber: src/db.ts (TRANSITIONS L86-96, transitionTo L366-396, recoverRunningTasks L432-444), src/executor.ts, src/worker.ts, src/index.ts, src/entities.ts. Metode: baca semua caller transitionTo + raw `UPDATE tasks SET state`; tanpa ubah kode.

## Diagram transisi (teks) — legal per TRANSITIONS vs di-enforce
```
planned → running   task_running (executor:109) | worker_claimed (worker:244)     enforced
planned → cancelled task_cancelled (executor:406)                                enforced
running → succeeded|failed  task_succeeded/failed (executor:255,289,293,350,388)  enforced
running → cancelled task_cancelled (executor:255, cancelRequested)               enforced
running → uncertain task_uncertain (executor:419,433) | recovery raw (db:435)    enforced
running → hung      task_hung (executor:515; wajib handle + SIGSTOP)             enforced
hung → running      task_resumed (executor:560) ⚠ JUGA worker_claimed (LEAK)     ENFORCEMENT BOCOR
hung → succeeded|failed   task_succeeded/failed (executor:255, proses mati saat hang) enforced
hung → cancelled    task_cancelled (executor:255 via cancel-hung SIGKILL)        enforced
hung → uncertain    task_uncertain (executor:450,459)                            enforced
uncertain → planned task_retry (index:502) | task_reconciled (index:547)         guard di API, bukan db
failed → planned    task_retry (index:502)                                       guard di API, bukan db
succeeded → ∅ ; cancelled → ∅ (terminal; percobaan → transition_denied db:379)   enforced
```
Ditolak ter-audit: transition_denied (db:374,379), cancel terminal (executor:472), hang non-running (executor:492), resume non-hung (executor:534). transitionTo sinkron tanpa await → aman race intra-proses.

## 3 celah teratas (berbukti, transisi ilegal masih mungkin via API)
1. **hung→running via POST /api/tasks/:id/claim** — claimTask TIDAK punya guard `state` (worker:145-254) dan TRANSITIONS.hung memuat "running" (db:91), padahal mandat (db:89) hanya resume. Proses tetap SIGSTOP, timer tetap pause (r.hung=true); state kini "running" → hang ditolak 409 (executor:500, r.hung true) DAN resume ditolak 409 (executor:533, state≠hung) → task beku selamanya sbg "running", lalu bisa di-report succeeded/failed (worker:419) tanpa eksekusi nyata.
2. **Boot recovery melewatkan hung** — recoverRunningTasks hanya `WHERE state='running'` (db:433); task hung saat restart tetap hung dgn proses yatim ter-STOP (setsid, executor:134) tanpa event recovery. resume→409 (tanpa handle, executor:542), satu-satunya jalan clean cancel→uncertain (executor:450). Dikombinasi celah #1: task hung zombie pasca-restart bisa di-claim→running→report "succeeded" tanpa bukti proses.
3. **Invariant "failed/uncertain→planned HANYA via retry/reconcile + idempotency_key" (db:83-85) tidak di-enforce state machine** — transitionTo hanya cek adjacency (db:377-381); pengaman ada murni di layer API (index:472-500, 518-545). Caller internal apa pun (entities/workflow, dsb.) bisa memanggil transitionTo(id,"planned",…) langsung tanpa key/budget-check — defense-in-depth hilang.

## Catatan & rekomendasi (tanpa ubah kode)
- hung→terminal di map sah utk jalur runTask (executor:255) — bukan celah; cancel-hung (executor:445-468) sesuai mandat.
- Rekomendasi: (a) guard `state==="planned"` eksplisit di claimTask sebelum transitionTo; (b) extend recoverRunningTasks → sertakan 'hung'→uncertain + event; (c) pindahkan cek idempotency_key ke transitionTo utk target "planned" dari failed/uncertain.
