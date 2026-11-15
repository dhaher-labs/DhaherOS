# API Reference — DhaherOS Control Plane (:3031)

REST API `Bun.serve` tanpa dependensi eksternal — dispatcher `handle()` di `src/index.ts`. Base URL: `$B = http://127.0.0.1:3031` (bind `*:3031`, tanpa layer auth — R04/R13). Semua request/response JSON; setiap mutasi ter-audit di `GET /api/events`.
Kode status: `200` ok · `201` dibuat · `202` diterima (async/rekonsiliasi) · `400` body/field tidak valid · `403` ditolak kebijakan (path, budget, capability, ACL/seat) · `404` tidak ditemukan · `409` konflik state machine · `500` internal. **401 tidak dipakai** — belum ada auth; penolakan selalu via 400/403 (gap terdokumentasi R04/R13). Sumber pendukung: `docs/swarm/R04-api.md`, `R13-org.md`, `R14-providers.md`.

## Tasks (`/api/tasks`)

| Method | Path | Body ringkas | Status utama |
|---|---|---|---|
| POST | `/api/tasks` | `goal, command, workspace` (wajib, di bawah `workspaces/`); `criteria?, timeout_sec≤600, budget_sec?, runtime?, provider?, execution=inline\|worker, depends_on?, capability_context?`; header `x-idempotency-key` | 201 (200 idem), 400, 403 |
| GET | `/api/tasks`, `/api/tasks/:id` | query `?state=` | 200, 404 |
| GET | `/api/tasks/:id/artifacts/:name` | — (allowlist, cap 256 KB) | 200, 403, 404 |
| POST | `/api/tasks/:id/cancel` | — | 200/202, 404, 409 |
| POST | `/api/tasks/:id/hang` | — (hanya state `running`) | 200/202, 404, 409 |
| POST | `/api/tasks/:id/resume` | — (hanya state `hung`) | 200, 404, 409 |
| POST | `/api/tasks/:id/claim` · `/heartbeat` · `/report` | protokol worker: `worker_id` (+ `seat` untuk claim) | 200/201, 400, 403, 404, 409 |
| POST | `/api/tasks/:id/retry` · `/reconcile` | — | 200/202, 404, 409 |

```bash
curl -s -X POST $B/api/tasks -d '{"goal":"demo","command":"echo hi","workspace":"/home/z/my-project/dhaheros/workspaces/demo"}'
curl -s -X POST $B/api/tasks/$ID/hang && curl -s -X POST $B/api/tasks/$ID/resume   # cancel: POST /api/tasks/$ID/cancel
```

## Orgs & Capability (`/api/orgs`)

| Method | Path | Body ringkas | Status utama |
|---|---|---|---|
| POST | `/api/orgs` | `name, roles[{name, capabilities[]}], members[{subject, role}]` | 201, 400, 409 |
| GET | `/api/orgs`, `/api/orgs/:id` | — | 200, 404 |
| POST | `/api/orgs/check` | `org, subject, capability` — verify-only; `allowed=false` tetap 200 + event `capability_denied` | 200, 400 |

```bash
curl -s -X POST $B/api/orgs/check -d '{"org":"org-alpha","subject":"alice","capability":"task.create"}'
```

## Workflows & Policy

| Method | Path | Body ringkas | Status utama |
|---|---|---|---|
| POST · GET | `/api/workflows`, `/api/workflows/:id` | `name, org, steps[{name, capability, command}]` (org harus ada) | 201, 400, 409, 404 |
| POST | `/api/workflows/:id/run` | `scope, workspace, capability_context{org, subject}` | 201, 400, 403 (no_policy_binding), 404 |
| POST · GET | `/api/policy/bindings` | `org, scope` (+ role/capability) | 201, 400, 409 |

```bash
curl -s -X POST $B/api/workflows/wf-demo/run -d '{"scope":"ops","workspace":"/home/z/my-project/dhaheros/workspaces/demo","capability_context":{"org":"org-alpha","subject":"alice"}}'
```

## Providers & Secrets

| Method | Path | Body ringkas | Status utama |
|---|---|---|---|
| POST · GET | `/api/providers` | `name, protocol, endpoint` — endpoint wajib lokal (zero-egress R14: non-lokal → `endpoint_not_local`) | 201, 400, 409 |
| GET | `/api/providers/:name` | — | 200, 404 |
| POST | `/api/providers/:name/test` | `model_id?, timeout_ms?` (≤15000) | 200 (ok true/false), 400, 404 |
| POST · GET | `/api/secrets` | `name, value` — nilai tidak pernah di-echo; GET hanya nama + has_value | 201, 400 |

```bash
curl -s -X POST $B/api/providers/p-echo/test -d '{}'   # daftar registry: GET /api/providers
```

## Knowledge (RAG)

| Method | Path | Body ringkas | Status utama |
|---|---|---|---|
| POST · GET | `/api/knowledge/sources` | `scope, path` (wajib di bawah `knowledge/`) | 201, 400, 403 (secret terdeteksi), 404 |
| POST | `/api/knowledge/search` | `scope, query` | 200, 400 |
| POST | `/api/knowledge/sources/:id/revoke` | — (invalidate cache) | 200, 404 |

```bash
curl -s -X POST $B/api/knowledge/search -d '{"scope":"ops","query":"runbook"}'
```

## Memory

| Method | Path | Body ringkas | Status utama |
|---|---|---|---|
| POST | `/api/memory` | `scope, label, subject, content`, `source_ref` (wajib utk agent-derived) | 201, 400, 403 |
| GET | `/api/memory`, `/api/memory/:id` | query `?scope=&label=` | 200, 400/403, 404 (revoked → 404) |
| POST | `/api/memory/:id/revoke` · `/api/memory/search` | revoke: —; search: `scope, query` | 200, 400, 404 |

```bash
curl -s -X POST $B/api/memory -d '{"scope":"ops","label":"catatan","subject":"alice","content":"..."}'
```

## Events & Utilitas

| Method | Path | Body/query ringkas | Status utama |
|---|---|---|---|
| GET | `/api/events` | `?task_id, type, from, to, limit` (clamp ≤2000) | 200 |
| GET | `/api/events/summary` | `?from, to` | 200 |
| GET | `/api/health`, `/api/workspaces` | — (health: ok\|degraded; workspaces: daftar dropdown UI) | 200 |

```bash
curl -s "$B/api/events?limit=5&type=task_denied"   # ringkasan: GET /api/events/summary
```

## Scheduler

| Method | Path | Body ringkas | Status utama |
|---|---|---|---|
| POST · GET | `/api/schedules` | `name≤100, workspace, command, interval_sec, timeout_sec?, budget_sec?, owner_{org,subject}+capability?` | 201, 400, 403 |
| GET · DELETE · POST | `/api/schedules/:id` | GET/DELETE: —; POST: `{enabled: boolean}` (enable/disable) | 200, 400, 404 |
| POST · GET | `/api/scheduler/kill-switch`, `/api/scheduler/status` | kill-switch: `{enabled: boolean}` wajib; status: — | 200, 400 |

```bash
curl -s -X POST $B/api/scheduler/kill-switch -d '{"enabled":false}'   # status: GET /api/scheduler/status
```

## Entities

| Method | Path | Body ringkas | Status utama |
|---|---|---|---|
| POST · GET | `/api/task-dependencies` | `child_task_id, parent_task_id` (parent harus ada; anti-cycle) | 201, 400 |
| POST · GET | `/api/decisions`, `/api/decisions/:id`, `/api/eval-runs` | decisions: `actor, decision, rationale` (append-only); eval-runs: `suite, passed, failed` (≥0); GET `?org=&subject=` — org tanpa subject → 403 | 201/200, 400, 403, 404 |

```bash
curl -s -X POST $B/api/task-dependencies -d '{"child_task_id":"...","parent_task_id":"..."}'   # ACL: GET /api/decisions?org=X&subject=Y
```

Referensi silang: gap keamanan & bypass ACL → `docs/swarm/R04-api.md`, `R13-org.md`; kontrak provider zero-egress → `R14-providers.md`.
