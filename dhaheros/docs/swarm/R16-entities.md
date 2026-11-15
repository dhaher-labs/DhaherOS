# R16 — Entities Audit (task 60w4-a, 2026-11-15)

Scope: READ-ONLY — audit src/entities.ts + API /api/task-dependencies, /api/decisions, /api/eval-runs (src/index.ts) vs plan §9. Nol perubahan kode.

## Kesesuaian plan §9 (V2DhaherOS_Plan.md:428-458) — 3 dari 22 entitas inti diimplementasi (Fase 10)
- TaskDependency (§9:444) → task_dependencies (entities.ts:20-26, UNIQUE pair :25); gate: child planned sampai parent terminal succeeded/failed/cancelled (entities.ts:80-82, :101-104) + release via registerTerminalHook (entities.ts:139-157) — konsisten "Task dengan state" §9:443.
- DecisionRecord (§9:454) → decision_records (entities.ts:27-34) append-only: POST wajib rationale (:198-202), tanpa rute mutasi (PUT/DELETE → 404, index.ts:1073 fallthrough).
- EvaluationRun (§9:456) → evaluation_runs (entities.ts:35-43); validasi passed/failed integer ≥0 (:281-287).
- Skema final OPEN (§9:470) — implementasi slice konsisten; definisi vs instance dipisah (§9:460): dependency = relasi antar instance task.

## CRUD & validasi (curl bukti, instance scratch :3038 — live :3031 down kill-switch terpasang, ops/daemon_health.log 14:36:21Z; dihentikan setelah uji)
- ENT-01: self-dep → 400 self_dependency; cycle A↔B → 400 dependency_cycle; ghost parent → 400 parent_task_not_found; dup → 400 duplicate_dependency; valid → 201 + child state=planned (semua deny ter-audit, entities.ts:84-87).
- ENT-02: tanpa rationale → 400 + event decision_denied=1; valid → 201 + GET detail actor/decision/rationale/scope utuh; PUT → 404, DELETE → 404 (append-only lolos tamper-test).
- ENT-03: passed "x"/-1/absent → 400 passed_harus_integer; valid → 201; GET list count=1.
- ACL (pola org AT-43): member mem-1 → 200 count=1 (decisions & eval-runs); nonmember → 403 cross_scope_read_denied (entities.ts:235-244); org hantu → 404 org_not_found (:231-234). Scratch db: decision_read_denied=3, decision_recorded=1, evaluation_run_recorded=1.
- Prior live evidence: logs/service-verify.log AT-ENT-01..03|PASS (termasuk jalur release: parent terminal → dependency_released → child succeeded).

## Temuan (GAP, tanpa perubahan kode)
- GAP-1: plan §9:454 menuntut "status revisi"+"sumber" pada DecisionRecord — schema entities.ts:27-34 tidak punya keduanya; append-only tanpa mekanisme revisi sama sekali (perlu keputusan pemilik; P24 OPEN).
- GAP-2: scope write tak tervalidasi — createDecision/createEvalRun menerima scope org fiktif (entities.ts:203, :280) sementara read ACL hanya jalan bila query org+subject (index.ts:1036, :1065) → decision ber-scope org hantu tersimpan & terlihat di GET global.
- GAP-3: task_dependencies tanpa scope/ACL & tanpa rute hapus — GET global tanpa filter (index.ts:1015-1018), dependency salah-buat tak bisa diundo kecuali cancel child.
- Minor: eval-run suite/command tanpa cap panjang (entities.ts:276-280; bandingkan command task cap 4000, index.ts:181); tanpa GET-by-id utk dependency/eval-run; list tanpa pagination (.all() penuh).

## Kesimpulan
Validasi deny-by-default, append-only decisions, ACL cross-scope, dan lifecycle dependency = lulus vs §9. 3 GAP terdokumentasi di atas untuk keputusan pemilik; tanpa perubahan kode (mandat R16).
