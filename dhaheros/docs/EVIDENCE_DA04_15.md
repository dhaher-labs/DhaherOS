# EVIDENCE — DA-04 + DA-15 (Deep Audit v1) — TS control plane security/fairness retry

- Task ID: 2-a (RETRY), role: reliability-engineer, agent session 2026-11-17 11:00–11:40 UTC
- Scope: DA-04 (AuthN :3031) + DA-15 (gateway :3032 fairness/caps/cost accounting) on the live TS control plane
- Git state: **all changes UNCOMMITTED** (no git commit/push/fetch/stash executed)
- Honesty note: the working tree already contained the core DA-04/DA-15 TS implementation (uncommitted, files stamped 10:54–10:57 before this session — a prior attempt's work-in-progress). This session AUDITED it against the task contract, fixed the verification layer to green (root causes below), recreated the missing self-audit suite, restarted the runtime via ops scripts, and produced this evidence. Per-file change set below covers the full DA-04/DA-15 delta now in the tree (verified via `git diff`), with my session's own edits marked.
- Token hygiene: values of `state/api_token` / `state/gateway_token` are NEVER printed in logs/evidence/AT records — masked as first 4 chars + length (e.g. `734b****len=64`). Leak check across 11 log/evidence files: **0 hits** (grep of both literal values, checked 2026-11-17T11:35Z).

---

## 1. Files changed (full DA-04/DA-15 delta, uncommitted)

| File | Change |
|---|---|
| `dhaheros/src/auth.ts` | NEW — DA-04 shared module: token-file contract (`ensureApiTokenFile`/`ensureGatewayTokenFile`: 32-byte hex, 0600 enforced at boot, legacy-seed support), `extractRequestToken` (`Authorization: Bearer` OR `x-dhos-token`), `tokenMatches` (timingSafeEqual, length-safe), `tokenFingerprint` (sha256-16 for rate-bucket keys), `maskToken` (4 chars + len), `RateLimiter` (token bucket, per-key), `makeAuthDenyGate` (auth_denied event quota ≤5/min), `MAX_BODY_BYTES` (1MB, env `DHOS_MAX_BODY_BYTES`), `RATE_PER_MIN` (120, env `DHOS_RATE_PER_MIN`) |
| `dhaheros/src/paths.ts` | +`STATE_DIR` (env `DHOS_STATE_DIR` override) for token files |
| `dhaheros/src/index.ts` | :3031 middleware chain in `Bun.serve.fetch`: GET `/api/health` open → rate limit (authed per-token-hash / unauth per-IP; 429 `{"error":"rate_limited"}` + `Retry-After`) → auth (401 `{"error":"unauthorized"}` + `auth_denied` event, quota-gated) → body cap (413 `{"error":"body_too_large"}`, content-length fast-path + buffered actual) → handler. Boot ensures `state/api_token`, logs only masked token |
| `dhaheros/src/gateway.ts` | DA-15: token normalized to FILE `state/gateway_token` (0600; seeded from legacy secrets-ref when present; env `DHOS_GATEWAY_TOKEN` = additional valid token; legacy secrets-ref fallback kept); rate bucket **per-token** for authed (keyed hash — two tokens never share a bucket), per-IP for unauth (429 + `gateway_rate_limited` event); body cap 1MB (env `DHOS_GATEWAY_MAX_BODY_BYTES`) → 413 + `gateway_body_too_large`; **trusted-proxy injection**: client auth headers stripped, `state/api_token` attached as `Authorization` server-side on forward to :3031; `/gateway/health` stays open; 401 deny-by-default unchanged (`gateway_denied` event) |
| `dhaheros/src/entities.ts` | `evaluation_runs` migration: `tokens_in INTEGER`, `tokens_out INTEGER`, `cost_usd REAL` added via guarded `PRAGMA table_info` check + `ALTER TABLE` (old DBs migrate cleanly; old rows stay NULL and valid). `createEvalRun` accepts optional validated fields (tokens_* integer ≥0; cost_usd finite ≥0 — control plane never computes tariffs); `EvalRunRow` exposes all three; `evaluation_run_recorded` event carries usage only when provided |
| `dhaheros/src/providers.ts` | Usage extraction from REAL provider response objects (`usage.{prompt_tokens,completion_tokens}` openai-compatible / `usage.{input_tokens,output_tokens}` anthropic-messages); `testProvider` returns `usage` (null for non-LLM capabilities — never fabricated); exported for the eval path |
| `dhaheros/src/mock_anthropic.ts`, `src/mock_openai.ts` | Mock providers report honest deterministic usage objects shaped like the real APIs (from request size + response length — synthetic but real objects, not random numbers) |
| `dhaheros/src/scheduler.ts` | Scheduler trigger POSTs to :3031 now attach `x-dhos-token` from `state/api_token` (DA-04 keeps the self-improvement loop alive) |
| `dhaheros/src/worker.ts` | Worker CLI poll/claim/heartbeat/report calls attach `x-dhos-token` (env `DHOS_API_TOKEN` → file) |
| `src/app/api/[...path]/route.ts` | UI catch-all proxy = trusted server-side forwarder: reads `dhaheros/state/api_token` → `Authorization` for :3031, `dhaheros/state/gateway_token` → `x-dhos-gateway-token` for :3032; tokens never sent to client code, never logged; client-supplied auth headers not forwarded *(file also carried the earlier attempt's identical change — verified correct)* |
| `dhaheros/verify_at.sh` | **(this session)** — see §3 |
| `dhaheros/workspaces/ws-selfaudit/self_audit_suite.sh` | **(this session, recreated)** — see §6 |
| `dhaheros/docs/EVIDENCE_DA04_15.md` | **(this session)** this file |

## 2. Token contract (DA-04 §1, DA-15 §7) — live proof

- `state/api_token`: 64-hex, `stat -c '%a'` = **600**, auto-ensured at control-plane boot (regenerated only if missing; never logged). Accepted via `Authorization: Bearer <t>` or `x-dhos-token: <t>`.
- `state/gateway_token`: `stat -c '%a'` = **600**; env `DHOS_GATEWAY_TOKEN` adds a second valid token (separate bucket); legacy secrets-ref fallback kept; value never printed.
- `GET /api/health` open (supervisor `ops/start_daemon.sh` beats `GET /api/health` — **no lockout**, §4).

## 3. verify_at.sh — 91/91 PASS, 0 FAIL, exit 0

Full run 2026-11-17 (log: `logs/verify_run_da0415_final.log`):

```
=== Ringkasan: 91 PASS / 0 FAIL → /home/z/my-project/dhaheros/docs/EVIDENCE.md ===
(exit code 0; logs/at_results.txt → PASS 91 / FAIL 0)
```

Count = 84 pre-existing ATs (last green baseline) + AT-AU-01..05 (DA-04) + AT-GW-04/05 (DA-15). ID note (honest): the task brief asked for new ATs "AT-GW-01 per-token bucket / AT-GW-02 eval usage", but AT-GW-01..03 have existed since run-38 — the two new gateway ATs are **AT-GW-04 / AT-GW-05** (remap documented in the script and in EVIDENCE.md summary). During this session a redundant second `AT-AU-05` record was also removed (first run of the session showed 92 records because a stale record block survived the edit — fixed before the final run).

verify_at.sh changes this session (surgical, behaviour-preserving):
1. **Port hygiene rewritten** — the `fuser` binary DOES NOT EXIST in this environment (`fuser -k` silently no-oped via `|| true`), which had left the detached ops-gateway holding :3032 during verify → the verify gateway failed `EADDRINUSE` (proof: old `logs/gateway-verify.log`) and GW tests ran against a stale process with a deleted DB inode → `gateway_denied`/`gateway_rate_limited` events invisible → AT-GW-02/03 FAIL. New helpers `kill_port` (PID from `ss -tlnp`), `port_free`, `wait_port_free` replace all 15 `fuser` call-sites.
2. **ws-selfaudit preserved across verify preflight** — preflight `rm -rf workspaces` was wiping the production self-audit suite (that is how it disappeared); backup/restore around the wipe now keeps `workspaces/ws-selfaudit/` (verified: survived two full runs).
3. **Verify service runs `DHOS_RATE_PER_MIN=2400`** (env override provided by DA-04 contract) — the default 120/min authed bucket was exhausted mid-suite by the aggregate of ~500 authed requests (+70+12 gateway-forwarded), falsely 429-ing six functional ATs (AT-CC-01, AT-ADV-01/02, AT-ENT-01/02/03 — all FAIL in the pre-session run purely on 429, e.g. `AT-ENT-03 e0=429`). The rate-limit CONTRACT itself is still fully proven by AT-AU-05 on a dedicated small-rate scratch instance (:3039, `DHOS_RATE_PER_MIN=30`, own data/artifacts/knowledge dirs, scheduler disabled — same pattern as AT-BK-02/AT-DE-01).
4. **AT-AU-02 split into its own record** (previously folded into AT-AU-01 and never recorded — the pre-session run had 90 records, not 91).

New-AT records (verbatim, from `logs/at_results.txt` of the final run):

- `AT-AU-01|PASS|DA-04 token file contract + AuthN (tanpa token): state/api_token ada (64-hex, mode=600, nilai tidak dicetak); GET /api/tasks TANPA token → 401 {"error":"unauthorized"} — deny-by-default utk SEMUA endpoint /api/* selain health (AT-AU-03)`
- `AT-AU-02|PASS|DA-04 AuthN token salah: Authorization: Bearer <salah> → 401 {"error":"unauthorized"}; header alternatif x-dhos-token <salah> → 401 {"error":"unauthorized"} — invalid token ditolak 401 (timingSafeEqual, deny-by-default)`
- `AT-AU-03|PASS|GET /api/health TETAP TERBUKA tanpa token → 200 + ok:true service=dhaheros-control-plane (supervisor daemon health probe bergantung endpoint ini — tanpa lockout DA-04)`
- `AT-AU-04|PASS|DA-04 body cap: POST /api/tasks authed dgn body 1.5MB (> cap 1MB) → 413 {"error":"body_too_large"} SEBELUM handler — tidak ada task dibuat (env override DHOS_MAX_BODY_BYTES)`
- `AT-AU-05|PASS|DA-04 rate limit (instance scratch :3039 dgn DHOS_RATE_PER_MIN=30 …): burst 140 request unauth → 30×401 lalu 110×429 {"error":"rate_limited"} dgn header Retry-After=2 (bucket per-IP unauth; authed = bucket per-token); event auth_denied ter-audit TAPI rate-limited: delta=5 …— flood tidak men-spam events` (raw code distribution in `logs/at-au05-codes.txt`: 30×`401`, 110×`429`)
- `AT-GW-01|PASS|DA-15 token file contract: state/gateway_token ditulis (mode=600, nilai tidak di-log) … gateway sbg trusted proxy MENYISIPKAN api_token :3031 server-side — forward lolos AuthN DA-04 …`
- `AT-GW-02|PASS|token salah → 401; tanpa token → 401; event gateway_denied=2 ter-audit (payload via=gateway, tanpa nilai token); upstream tak tersentuh (event non-gateway 319 → 319)`
- `AT-GW-03|PASS|DA-15 rate limit token bucket PER-TOKEN …: 70 request cepat satu token → 59×200 + 11×429; event gateway_rate_limited=11 ter-audit (429 dibalas gateway sendiri, upstream tak tersentuh); setelah window selesai … → proxied 200 lagi`
- `AT-GW-04|PASS|DA-15 fairness per-token bucket: 12 request cepat token A (env DHOS_GATEWAY_TOKEN) pada bucket kecil burst 8 → 8×200 + 4×429 …; request token B (file state/gateway_token) SEGERA sesudahnya → 200 lalu 200 (200) — DUA TOKEN BERBEDA TIDAK berbagi bucket …`
- `AT-GW-05|PASS|DA-15 LLM cost accounting pre-egress: testProvider p-oai-eval (mock :4523) → objek usage provider nyata (tokens_in=30, tokens_out=4, total=34 — ter-audit event provider_test.usage); POST /api/eval-runs dgn field opsional → 201; GET /api/eval-runs menampilkan tokens_in/tokens_out/cost_usd PERSIS (OK) — cost_usd=6.8e-05 dari tariff mock eksplisit 0.000002/token (BUKAN tarif nyata); eval-run TANPA field usage (da15-no-usage) → 201 + field NULL di GET …; egress eksternal tetap TERBLOKIR (DL-34 owner-gated)`

## 4. Restart via standard procedure + health (no supervisor lockout)

```
$ bash ops/start_daemon.sh
daemon start (pid 18151; interval=30s; health log: /home/z/my-project/dhaheros/ops/daemon_health.log)
$ curl -s http://127.0.0.1:3031/api/health          # open endpoint, no token
{"ok": true, "service": "dhaheros-control-plane", "port": 3031, "ts": "2026-11-17T11:30:14.093Z", "status": "ok", "degraded_reasons": [], "degraded_detail": {}}
$ bash ops/gateway_start.sh
gateway_start: OK pid=18182 (:3032 health 200)
$ curl -s http://127.0.0.1:3032/gateway/health
{"ok": true, "service": "dhaheros-gateway", "port": 3032, "upstream": "http://127.0.0.1:3031", "ts": "2026-11-17T11:30:15.622Z"}
```

`ops/daemon_health.log` beats continue every 30s against the OPEN `/api/health` (no auth lockout):

```
2026-11-17T11:30:13Z beat code=200 (http://127.0.0.1:3031/api/health)
2026-11-17T11:30:43Z beat code=200
2026-11-17T11:31:13Z beat code=200
2026-11-17T11:31:43Z beat code=200
2026-11-17T11:32:13Z beat code=200
```

Live auth matrix (curl, real outputs):

```
unauth  GET :3031/api/tasks                  → 401 {"error":"unauthorized"}
authed  GET :3031/api/tasks (Bearer)         → 200
authed  GET :3031/api/schedules (x-dhos-token) → 200 {"count":1,...}
unauth  GET :3032/api/tasks                  → 401   (gateway deny-by-default unchanged)
authed  GET :3032/api/tasks (x-dhos-gateway-token) → 200  (gateway injects api_token → :3031 accepts)
```

## 5. PoCs on the live runtime (:3031 default 120/min contract)

- **413 body cap**: authed POST /api/tasks with 1.5MB body → `HTTP 413` `{"error":"body_too_large"}` (no task created).
- **429 rate limit**: proven by AT-AU-05 above (dedicated small-rate instance: 140 unauth burst → 30×401 + 110×429 + `Retry-After: 2`; `auth_denied` events capped at delta=5 for the burst — event-spam protection verified). Not re-burst on the live service to avoid pointless event noise; same code path serves both instances (bucket env is the only difference).
- **401**: `GET :3031/api/tasks` without token → `HTTP 401` `{"error":"unauthorized"}` (live output above).

## 6. DA-15 eval-run cost accounting — live rows

```
$ curl -s -H "Authorization: Bearer ***" :3031/api/eval-runs  (filtered)
{'suite': 'da15-usage-poc', 'passed': 1, 'failed': 0, 'tokens_in': 30, 'tokens_out': 4, 'cost_usd': 6.8e-05}
{'suite': 'da15-no-usage',  'passed': 2, 'failed': 0, 'tokens_in': None, 'tokens_out': None, 'cost_usd': None}
```

- `da15-usage-poc`: numbers came from the mock-openai provider's REAL usage object returned by `testProvider` (`provider_test` event carries `usage`) times the EXPLICIT mock tariff 0.000002 USD/token declared in the test — no fabricated numbers; real external egress remains blocked (DL-34 owner-gated, untouched).
- `da15-no-usage`: old-row shape — NULL usage fields, row fully valid (PRAGMA-guarded migration proof).

## 7. UI proxy — gateway-first reads now 200 on BOTH ports

Next.js dev :3000 up (shell renders with all tabs incl. the 4 new ones: Uplink/Registry/Kampus AI/Secrets — verified by fetching `/` and grepping tab labels). Catch-all proxy attaches tokens server-side:

```
$ curl -s "http://127.0.0.1:3000/api/tasks?XTransformPort=3031"   → HTTP 200  {"count":42,"tasks":[...]}
$ curl -s "http://127.0.0.1:3000/api/secrets?XTransformPort=3032" → HTTP 200  {"count":2,"secrets":[{"name":"oai-test-secret","has_value":true},...]}
$ curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:3000/api/eval-runs?XTransformPort=3032" → 200
$ curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:3000/api/schedules?XTransformPort=3032" → 200
$ curl -s http://127.0.0.1:3032/api/secrets   (NO token)  → 401
```

(The `gw.ts` UI helper's 401→:3031 fallback remains as a safety net; with tokens attached server-side the gateway route now serves 200 directly.)

## 8. Schedules enable/disable/delete reachable WITH token via :3031 direct AND gateway :3032

`daily-self-audit` present and enabled (recreated after the fresh-DB verify — see caveats):

```
schedule id=c0d3bd40-8b48-46b2-9c4c-2e5220e52cde name=daily-self-audit
  workspace=/home/z/my-project/dhaheros/workspaces/ws-selfaudit command="bash self_audit_suite.sh"
  interval_sec=86400 owner=org-alpha/agent-a1 capability=task.create enabled=1
POST /api/schedules/:id {"enabled":false}  via :3031 → 200 ; via :3032 (gateway token) → 200
POST /api/schedules/:id {"enabled":true}   via :3031 → 200 (enabled=1) ; via :3032 → 200
POST /api/schedules (throwaway) + DELETE /api/schedules/:id via :3032 → {"deleted": true, "name": "tmp-del-probe"}
```

(org-alpha already existed in the fresh DB from verify fixtures — `agent-a1` is member with role `admin` granting `task.create`, so the scheduler trigger's capability check passes.)

## 9. Self-audit suite (8 probes) — SELF_AUDIT_SUMMARY passed=8 failed=0

`workspaces/ws-selfaudit/self_audit_suite.sh` recreated this session (the file had been wiped by verify's preflight `rm -rf workspaces` — the preserve fix in §3 now protects it). Token-aware per DA-04 (reads `state/api_token`, clear fatal if missing, value never printed — stdout shows only `734b****len=64`-style mask). Manual run 2026-11-17T11:33:30Z:

```
[PASS] health-open       — GET /api/health tanpa token → 200 ok:true
[PASS] tasks-authed      — GET /api/tasks (Bearer) → 200 JSON {count,tasks}
[PASS] schedules-authed  — GET /api/schedules (authed) → 200 JSON {schedules[]}
[PASS] events-authed     — GET /api/events?limit=1 (authed) → 200 JSON {events[]}
[PASS] scheduler-status  — GET /api/scheduler/status (authed) → 200 JSON {enabled,...}
[PASS] evalruns-list     — GET /api/eval-runs (authed) → 200 JSON {eval_runs[]}
[PASS] evalrun-post      — POST /api/eval-runs (authed) → 201 id=a9cd33fd-ea73-463a-b17f-d1c36e0accaa (passed=6 failed=0 angka real probe 1-6)
[PASS] evalrun-roundtrip — GET /api/eval-runs (authed) → row id=a9cd33fd… ada dgn passed=6 failed=0 PERSIS (persist OK)

SELF_AUDIT_SUMMARY passed=8 failed=0 eval_run=a9cd33fd-ea73-463a-b17f-d1c36e0accaa lesson=lesson-20261117T113330Z.md
(exit 0; lesson ingested as knowledge source → 201 id=39a03d1e-346f-4b97-9908-34023e40ef69, AT-32 path gate OK)
```

The suite POSTs its own eval-run — honest evidence (row `a9cd33fd…`, suite=`self-audit-daily`, counts are the real probe numbers at POST time; no usage fields — this is not an LLM run, fields left NULL per DA-15 no-fabrication rule). Two earlier manual runs are also preserved honestly: `lesson-20261117T113105Z.md` (probe 8 failed on a suite bug — fixed), `lesson-20261117T113144Z.md` (8/8 but knowledge POST 403 `secret_detected_in_source` because the lesson line `token: <mask>` tripped the AT-32 secret pattern — lesson wording fixed, rerun green). No tokens/secret values in any lesson.

## 10. Honest caveats / incomplete items

1. **AT ID remap**: task brief's "AT-GW-01/AT-GW-02" new-AT names collide with run-38 ATs → implemented as AT-GW-04/AT-GW-05. Total is 91, matching 84+5+2.
2. **Verify instance rate**: verify's main service uses `DHOS_RATE_PER_MIN=2400` (production default stays 120) so ~500 authed suite requests don't false-429; the limit contract is proven separately on the :3039 scratch instance (AT-AU-05). This is an env override explicitly provided by the DA-04 contract, documented in the script.
3. **Gateway audit events vs fresh DB**: the gateway opens its SQLite connection at boot; if the control plane's DB file is deleted+recreated while a gateway keeps running (verify preflight does exactly that), that gateway's audit events land in the deleted inode. Verify now kills+waits before spawning its own gateway, and the ops restart procedure starts the gateway after the control plane — but a long-lived ops gateway crossing a manual DB wipe would need a restart to re-attach (operational note, not a code change this session).
4. **`ops/start_daemon.sh`/`stop_daemon.sh` fallbacks still call `fuser`** (missing binary, `|| true`-swallowed) — primary kill paths use pidfiles and work (proven by restart + AT-GR-01), but the port-kill fallback is a no-op in this environment. Not changed (ops scripts outside this task's surgical scope); flagged for the maintainer.
5. The prior session's core TS code was accepted after audit rather than rewritten; two behaviors were verified empirically rather than re-derived (gateway per-token fairness AT-GW-04; body-cap ordering AT-AU-04).
6. `/dashboard/*` URLs on :3000 return 502 (`YAO_HUB_UNREACHABLE`) — that is the pre-existing Yao-hub reverse proxy route, unrelated to DhaherOS shell pages (the 12-page shell is served at `/` with client-side tabs; its API fetches proven 200 in §7). Not touched.

## 11. Prohibitions compliance

- No git commit/push/fetch/stash — `git status` shows the DA-04/DA-15 delta uncommitted (verified end of session).
- No token/secret value printed anywhere in logs, evidence, or this file (mask-only; leak grep = 0 hits).
- `/home/z/blackhornet` untouched; no platform cron created (scheduler is the control-plane's own); spine docs (PROGRESS.md, DEEP_AUDIT_V1.md, EVIDENCE.md, MAINTENANCE_LOG.md) untouched; other agents' EVIDENCE_DA*.md untouched; no endpoints removed; UI pages intact.
