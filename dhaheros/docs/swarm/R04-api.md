# R04 — API Validation Audit (DhaherOS control plane :3031)

Tanggal: 2026-11-15 · Metode: audit statis src/index.ts (±30 route) + curl live (GET read-only + 1 POST invalid). Tidak ada kode diubah.

## Tabel endpoint → validasi → temuan

| Endpoint | Validasi di server | Temuan / Gap |
|---|---|---|
| GET /api/health | tanpa input | 200 ok (curl ✔) |
| GET /api/tasks | filter `state` string apa pun | **state tanpa whitelist** — `?state=bogus_state_xyz` → 200 count 0, silent |
| GET /api/tasks/:id | 404 jika tak ada; decodeURIComponent path | decode `%` rusak → 500 (bukan 400) |
| GET /api/events | limit clamp ≤2000, NaN→default 200 | `?limit=abc` → silent fallback 200, tanpa 400; `from/to` tak divalidasi |
| GET /api/events/summary | from/to string bebas | sama: tak divalidasi format |
| POST /api/tasks | JSON parse 400; goal/command/timeout/budget/runtime whitelist; workspace+path deny ter-audit | **400 invalid body TIDAK ditulis sbg event audit** (beda dgn denial semantik yg ada task_denied); goal/criteria tanpa max-length; idem key tanpa batas |
| POST /api/tasks (body kosong) | parse gagal → 400 "body JSON tidak valid" (curl ✔ 400) | deny aman, tapi tanpa jejak audit |
| GET/POST /api/orgs, /api/orgs/:id | createOrg: name/roles/members wajib; GET 404 | ok |
| POST /api/orgs/check | field kosong → allowed=false + event capability_denied | 200 (bukan 400) utk field kosong — by design deny-by-default, ok |
| GET/POST /api/workflows, /:id, /:id/run | parse 400 + validasi di workflow.ts | ok (statis) |
| GET/POST /api/policy/bindings | parse 400 + bindPolicy | ok (statis) |
| GET/POST /api/providers, /:id, /:id/test | nameValid, dup 409, endpoint localhost-only | ok (statis) |
| GET/POST /api/secrets | nilai tak di-echo; GET hanya nama | **tanpa auth** — siapa pun bisa set secret |
| GET/POST /api/knowledge/*, revoke | scope/query wajib (400), path deny-by-default ter-audit | ok |
| GET/POST /api/memory*, /:id, revoke | scope/label/query wajib (400 `scope_wajib` — curl ✔) | ok; deny konsisten |
| GET /api/decisions, /:id | ACL org+subject via crossScopeDenial | **BYPASS: `?org=x` tanpa subject → skip ACL, return semua record** (curl ✔ 200 count 1); pola sama di /api/eval-runs |
| GET/POST /api/eval-runs | suite/passed/failed integer ≥0 | bypass ACL idem decisions |
| GET/POST /api/schedules*, kill-switch | `{enabled: boolean}` wajib 400; name≤100; interval min/max; workspace deny | **kill-switch tanpa auth** |
| GET /api/scheduler/status | tanpa input | 200 ok (curl ✔) |
| GET/POST /api/task-dependencies | child/parent wajib, parent harus ada (400 ter-audit) | ok |
| Semua route | — | **Bun.serve tanpa hostname → bind `*:3031` (ss: LISTEN \*:3031), semua endpoint TANPA auth/token** |

Bukti curl: 5 GET 200 (health/tasks/events?limit=5/knowledge/sources/scheduler/status) + probe (tasks?state=bogus→200; events?limit=abc→200; memory?scope=→400; decisions?org tanpa subject→200 leak) + POST /api/tasks body kosong→400 & `{}`→400 (tidak ada task dibuat).
## 3 gap teratas
1. **Eksposur jaringan + tanpa auth**: bind `*:3031` (0.0.0.0) tanpa token di semua endpoint, termasuk /api/secrets dan scheduler/kill-switch. Rekomendasi: `hostname: "127.0.0.1"` + auth (pola gateway.ts).
2. **ACL bypass read**: `GET /api/decisions` & `/api/eval-runs?org=X` tanpa `subject` melewati crossScopeDenial dan mengembalikan seluruh record. Rekomendasi: org tanpa subject → 400/403.
3. **Denial 400 tidak ter-audit**: 400 invalid body/field (POST /api/tasks dll.) tidak menulis event audit, beda dgn denial semantik. Rekomendasi: insertEvent `request_denied` utk semua 400. Minor: whitelist `state` filter, 400 utk `limit` tak valid, max-length goal/criteria, decodeURIComponent → 500.
