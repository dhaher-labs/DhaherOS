# R30 — Browser UI Test (Dhaher OS UI :3000 / control plane :3031)

## 1) Shell indicators (curl -s http://localhost:3000) — PASS
Title "Dhaher OS — Control Plane"; 9x "Dhaher"/4x "DhaherOS"; class `dhos-wallpaper` (SSR);
`aria-label="Dock"`, "Dhaher OS mark", "Dhaher OS pages", "Open command bar";
boot-flash "Control plane probing". Fetch pakai relative path + `XTransformPort=3031`.

## 2) Mapping tab → endpoint → backend (index.ts) → curl live
| UI fitur | Endpoint (method) | Route | curl |
|---|---|---|---|
| header/health | /api/health (GET) | L562 | 200 |
| tasks-tab | /api/tasks (GET/POST) | L588/L586 | 200 |
| task-detail | /api/tasks/:id (GET) | L597 | ok |
| task actions | /api/tasks/:id/cancel\|hang\|resume (POST) | L600/607/613 | ok |
| orgs-tab | /api/orgs (GET/POST), /api/orgs/check (POST) | L679/663, L692 | 200/ok |
| memory-tab | /api/memory?scope= (GET), POST + /:id/revoke + /search | L883, L861/892/902 | 200/ok |
| events-tab | /api/events/summary (GET), /api/events?limit (GET) | L923, L929 | 200 |
| scheduler-tab | /api/scheduler/status (GET), /api/schedules (GET/POST), kill-switch (POST) | L973, L962/952, L963 | 200/ok |
| knowledge-tab | /api/knowledge/sources (GET/POST), /search, /:id/revoke | L830/815, L834, L848 | 200/ok |
| providers-tab | /api/providers (GET/POST), /:name/test (POST) | L773/761, L778 | 200/ok |
| lib.ts (tanpa pemakai) | /api/workflows (GET), /api/policy/bindings (GET) | L719, L755 | 200 |

## 3) Endpoint backend TIDAK dipanggil UI (bukan bug)
/api/tasks/:id/{claim,heartbeat,report,retry,reconcile}; /api/workflows POST+:id/run;
/api/policy/bindings POST; /api/secrets; /api/schedules/:id; /api/task-dependencies;
/api/decisions; /api/eval-runs. 404 awal di /api/memory & /api/events hanya karena
curl uji pakai `?` ganda; api() UI sudah benar pakai `&XTransformPort=3031`.

## Verdict
UI→endpoint tidak-ada: 0 (semua wired); 12/12 GET live = 200. Minor: qk.workflows +
tipe Workflow/PolicyBinding di lib.ts belum dipakai tab manapun (hook belum dipasang).
