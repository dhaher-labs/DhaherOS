# DEEP_AUDIT_V1 — DhaherOS

> Spine document for the post-external-audit remediation roadmap.
> Trigger: external static review (ChatGPT, 2026-11-15, repo @ c84be7d) + owner directive to fix everything.
> Status of referenced items DA-xx is tracked here only — other docs point here, never duplicate.

Created: 2026-11-15 (WIB). Last updated: 2026-11-15 wave-1 complete.

## Method

- Intake: all P0 claims of the external review verified locally against source (all confirmed).
- Wave-1 (2026-11-15): 8 read-only audit sub-agents in parallel — 54-a Python ecosystem, 54-b Rust workspace, 54-c TS control plane, 54-d security, 54-e docs-vs-reality, 54-f UI wiring, 54-g supply chain, 54-h autonomy/self-improvement.
- Gate discipline: owner-gated items produce proposals only; auto items land via swarm/orchestra batches with AT evidence.

## Verified external-review findings (all confirmed 2026-11-15)

| # | Finding | Verification |
|---|---|---|
| R1 | Two control planes, D1 (Rust-first) vs TS prototype bookkeeping conflict | Confirmed → reconciled in DECISIONS.md D1 + control-plane/README (G-BSTACK relabeled = migration-execution planning, not language re-decision) |
| R2 | Task contract mismatch: no `Verifying` state; `criteria` stored but never evaluated; success = exitCode 0 | Confirmed (db.ts TRANSITIONS, executor.ts:215) → DA-02 |
| R3 | :3031 bound all interfaces (auth bypass risk) | Confirmed → FIXED 2026-11-15 (loopback bind, both copies, compile recheck OK) |
| R4 | Zero GitLab pipelines; stale test numbers (366/375/553/474/539 circulating) | Confirmed → .gitlab-ci.yml added; docs/STATUS.md canonical; stale lines annotated |

## Wave-1 new findings (not in external review)

### P0
- **S1** `control-plane/src/index.ts` — :3031 has **no AuthN at all**; secrets GET/POST, task create reachable by any local process; `capability_context` optional (omit → no capability check). → DA-04.
- **S2** 7 live Telegram bot tokens hardcoded in `swarm-config/dhaher-swarm.sh:34-40` (public repo). CONTAINED 2026-11-15 (env-ified `DHOS_TG_*`, 0 residual in working tree). Rotation + history purge required. → DA-05 (owner).
- **S3** Unattended `git add -A; commit; push` in `immortal_daemon.py:176-204`, `upgrade_loop.py:132-150`, `self-upgrade.sh:109-142` + self-propagating post-merge hooks into 7 repos → auto-publishes worktree garbage. → DA-06 (owner-gated).
- **S4** Sandbox is regex-only; symlink workspace bypass (`isInside` uses `resolve`, not `realpath`); globs/base64/subshell bypasses. Only real barrier = user z perms. → DA-03 (owner-gated, OS boundary).
- **S5** `src/security/permissions.py` (RBAC/ABAC) has zero call sites — dead; `shell.py:175` copies full parent env (secret leak) and no process-group kill.
- **S6** Control plane :3031/:3032 were NOT RUNNING — root cause of owner complaint "UI banyak fitur tidak tersedia" (28 UI features were wired but backend down). FIXED 2026-11-15: daemon supervisor (pid 5061, 30s health loop) + gateway (token-gated, 401 deny-by-default → 200 with provisioned `gateway_token`).
- **S7** Rust toolchain absent in sandbox; `BH_RUNTIME=rust` unexecutable; 77-tests claim never verified here. → DA-07 (owner-gated provisioning).
- **S8** `self-upgrade.sh` verify theater: tests run on unpatched clone, then auto-push.

### P1 (condensed)
- No `verifying`/criteria evaluation (spec ready: opt-in `verify:true`, ~100–120 LOC, 6 files, 5 new ATs; must extend recoverRunningTasks + cancel/hang/health for verifying; AT-ADV-01 conflict forces opt-in design). → DA-02.
- ~4.4k LOC orphan `*_tool.py` twins; 6.3k LOC unreachable selftests; `colony/orchestration/` subsystem unwired; sovereign.py prints "Pipeline OK" on error; run_mvp_tests.py counts SystemExit as PASS.
- Python dashboard `web_server.py:96` binds 0.0.0.0:8080 (CORS `*`); mesh_bus HTTP + radar UDP unauthenticated.
- DockerSandbox ignores timeout; orphan containers; JeumpaProvider blocking IO inside async (single actor thread stall).
- Backup `cp_raw` fallback = torn-copy risk; no integrity_check/sha256 in manifest.
- Gateway rate bucket per-IP (all loopback clients share one bucket); no request-body cap on :3031/:3032.
- No LLM token/cost accounting (budget = wall-clock only) — must precede real egress (DL-34 owner-gated, unchanged).
- Runtime federation: OpenCode/Hermes adapters absent (D3 target); bun/node/python3 only.
- Docs fragmentation: TASKS.md T-009f claims CI completed 2026-07-25 (false); 4 extra stale baselines (ARCHITECTURE 474, ROADMAP 539, AT ledgers 75-vs-79); charter says 12 domains vs D10 = 8; README_id/zh drift; `execution_tool.MODES=["paper","mt5","oanda","binance"]` misleading (reserved labels, no connectivity); RUNTIME_CONTRACT Δ (Created/Blocked/retry-as-new-instance/audit-log split) undisclosed.

### P2 (condensed)
- Unpinned Python deps (no lock/hashes); curl|bash installers incl. third-party hermes installer; install.sh writes keys without chmod 600; root systemd services; duplicated installers; pandas+sqlalchemy unused; e2b.toml multi-forge clone fallback; unbounded per-connection threads in bh-rtd daemon; omega genome mutation = random JSON nothing consumes; thinking/** fully dead.

## Roadmap (DA-xx)

| ID | Item | Gate | Acceptance (evidence required) |
|---|---|---|---|
| DA-01 | Python test re-baseline (run suite, record real numbers; unblock CI python job) — **DONE 2026-11-17: pytest real 581 collected → 552 passed/29 skipped/0 failed/0 errors (7.80s, pytest 9.0.2, Py 3.12); dicatat di DhaherOS/docs/STATUS.md — mensubsumsi angka stale 375/22 dan klaim tak terverifikasi 553** | auto | STATUS.md updated from real run output — TERPENUHI |
| DA-02 | Verifying state + opt-in criteria evaluator (spec above) — **DONE 2026-11-16: 84/84 AT PASS (79 lama + 5 VF baru)** | auto | verify_at.sh 79/79 + 5 new VF ATs PASS; no existing AT regressed |
| DA-03 | Real OS boundary: dedicated UID + bwrap/landlock namespace, realpath workspace admit; demote pattern checks to defense-in-depth | **owner** | bypass PoC fails under new boundary; ATs green |
| DA-04 | AuthN on :3031 (+ rate limit + body cap; UI catch-all routes via :3032 token) — **DONE 2026-11-17: bearer/x-dhos-token via state/api_token (0600, auto-provision), /api/health satu-satunya endpoint terbuka, auth_denied ter-audit (≤5/mnt); rate limit per-token/per-IP → 429+Retry-After; body cap → 413; UI proxy attach token server-side (dua jalur :3031/:3032 → 200); AT-AU-01..05; verify_at.sh 91/91 PASS** | auto | unauth request → 401; UI matrix all green via gateway — TERPENUHI |
| DA-05 | Rotate 7 TG tokens + purge Git history | **owner** | tokens revoked at Telegram; history rewritten |
| DA-06 | Auto-push governance: pushes require decision_record/approval; remove hook propagation | **owner** | push attempts without approval fail-closed, audited |
| DA-07 | Provision Rust ≥1.85; cargo check + tests once; commit binary path for RtdLauncher | **owner** | cargo check clean; test count recorded in STATUS.md |
| DA-08 | `bh-control` crate: SQLite task table + append-only event log + replay-on-start (D1 strangler-fig step 1) | auto (after DA-07) | restart-recovery drill evidence |
| DA-09 | Wire memory seam: InfinityHost → UdsMemoryClient + rtd_memory_server spawn | auto (after DA-07) | daemon restart preserves thread state |
| DA-10 | UI: mount orphaned nexus/kampus AI-chat + role registry into shell; per-schedule enable/disable/delete + secrets page; route via :3032 — **DONE 2026-11-17: 4 halaman shell baru hidup (Uplink SSE chat, Registry 595 roles live, Kampus AI grounded chat, Secrets masked — nilai tak pernah dirender/log); schedules enable/disable/delete ke endpoint real (e2e verified: disable→enable→delete, 0 residu); reads gateway-first (:3032) dgn fallback 401→:3031; secrets-delete tak ada endpointnya → tombol disabled + tooltip jujur; 12 halaman total, 8 lama tak tersentuh** | auto | browser-evidenced feature list — TERPENUHI (EVIDENCE_DA10.md) |
| DA-11 | Supply chain: requirements.lock w/ hashes; drop pandas/sqlalchemy; chmod 600 .env; kill curl|bash; dedupe installers — **DONE 2026-11-17: requirements.lock 9/9 pin dgn sha256 real (artifact di-download lalu diverifikasi ulang 9/9 OK, catatan platform di header lock); pandas+sqlalchemy dihapus (0 import site terbukti rg); .env: 0 file ada (honest no-op); 9 situs curl|bash → download-to-file-then-run (bash -n green); installer duplikat pre-rebrand diarsipkan + komentar pointer** | auto | lockfile committed; installers re-run clean — TERPENUHI |
| DA-12 | Docs canonization — **DONE 2026-11-16: 14 file, sweep rg 0 stale un-annotated** | auto | grep sweep returns zero stale claims |
| DA-13 | Python dead-code quarantine: archive ~4.4k LOC twins + selftests decision; fix fake-success trio (sovereign/unified_launcher/run_mvp_tests) — **DONE 2026-11-17: 24 file/10.656 LOC diarsipkan ke DhaherOS/archive/dead_code_20261117/ (9 twins *_tool.py = 4.331 LOC zero-referensi terbukti per-file; 15 selftests = 6.325 LOC tak pernah dikoleksi pytest); trio diperbaiki (sovereign gagal → 'TRADING PIPELINE FAIL' + exit 1; unified_launcher propagate kegagalan + exit 1; run_mvp_tests SystemExit≠0 = FAIL); compileall rc 0 + import-smoke green; file_tool.py DIPERTAHANKAN (masih hidup — bukti import)** | auto | imports green; tests green — TERPENUHI |
| DA-14 | Python security wiring: web_server/mesh_bus/radar loopback default; shell.py minimal env + group kill; DockerSandbox timeout+reaper; PermissionEngine wire-or-delete — **DONE 2026-11-17: web_server 127.0.0.1 default (env opt-in) + CORS loopback-only (ss probe: LISTEN 127.0.0.1:18099); mesh_bus HTTP + radar UDP loopback default + optional shared-token (constant-time); shell.py env whitelist PATH/HOME/LANG/TMPDIR + setsid/killpg (orphan probe: 0 proses tersisa); DockerSandbox timeout enforced + reaper labeled dhaheros-sandbox=1 (docker absen di sandbox — dibuktikan dry-run fake-client, diungkapkan jujur); PermissionEngine WIRED sbg command gate DHOS_SHELL_ROLE (default-off, fail-closed error 1006); 30 test baru PASS + regresi 10 PASS** | auto | bind probe evidence; orphan-process test — TERPENUHI |
| DA-15 | Gateway fairness (per-token bucket) + body caps + LLM cost accounting pre-egress — **DONE 2026-11-17: gateway rate bucket per-token (bukan per-IP) + body caps; eval_runs + kolom tokens_in/tokens_out/cost_usd (ALTER guarded PRAGMA table_info, db lama aman); PoC da15-usage-poc: tokens_in=30 tokens_out=4 cost_usd=6.8e-05 (mock usage × tariff eksplisit — tanpa fabrikasi); row tanpa usage → NULL valid; AT-GW-04/05; egress real TETAP OPEN (DL-34 owner)** | auto | rate-limit PoC; cost fields in eval-runs — TERPENUHI |
| DA-16 | GitLab CI first green run (runner config) | **owner** | pipeline green badge |
| DA-17 | Backup durability: delete cp_raw fallback; sha256 + integrity_check in manifest/restore — **DONE 2026-11-17: fallback cp_raw dihapus (VACUUM INTO gagal = gagal keras); manifest +db_sha256/integrity_check/source_integrity_check; restore fail-closed (manifest+sha+integrity WAJIB sebelum swap); drill 7/7 PASS — DIREGENERASI saat finalize (log asli hilang bersama script untracked; scripts/da17_drill.sh dibangun ulang + ops/da17_drill.log kini TERKOMIT): tamper+no-manifest ditolak, scratch :3037 boot counts MATCH (42), live recovery dari snapshot (health OK + tasks MATCH + schedule kembali); PELAJARAN: gateway memegang koneksi db persisten → db swap wajib stop/start gateway dulu (drill script menangani; prosedur di MAINTENANCE_LOG)** | auto | restore drill evidence — ops/da17_drill.log (7/7 DRILL-PASS, terkommit) + AT-BK-01/02 PASS |
| DA-18 | Honest self-improvement loop on TS control plane: daily schedule → suite run → auto eval-runs → follow-up task on failure → knowledge ingest (provenance) — **DONE 2026-11-17: schedule 'daily-self-audit' (86400s, capability-gated org-alpha/task.create) hidup + suite 8 probe murah + 1 siklus penuh terbukti (task 20910519, eval-run 6f8c55e4 passed=8 failed=0 real, lesson self-audit ingested dgn provenance)** | auto (after DA-02) | one full cycle evidence in EVIDENCE.md — TERPENUHI (entry wave-3 DA-18) |

## Batch plan (orchestra, 12 roles/run)

1. Next batch: DA-02, DA-12, DA-13, DA-10 (parallel-safe). — **SELESAI (DA-02/12 2026-11-16; DA-13/10 2026-11-17)**
2. Following: DA-11, DA-14, DA-17, DA-15, DA-18. — **SELESAI (DA-17/18 2026-11-17; DA-11/14/15 2026-11-17 finalize)**
3. Owner-gated queue awaiting decision: DA-03, DA-05, DA-06, DA-07, DA-16 (+ standing DL-34 real-LLM egress, G-BSTACK migration execution planning). — **SATU-SATUNYA SISA; DA-08/09 menunggu DA-07**

**Status ledger 2026-11-17 (finalize)**: seluruh item `auto` (DA-01, 02, 04, 10, 11, 12, 13, 14, 15, 17, 18) = DONE dgn bukti; tersisa owner-gated (DA-03, 05, 06, 07, 16) + DA-08/09 (menunggu DA-07) + DL-34.

## Evidence ledger (2026-11-15)

- :3031 loopback bind fix — compile recheck OK (both copies); commits a5d3fc5 (working), 2eea600 (public).
- Daemon supervisor + control plane UP (pid 5061, health log ops/daemon_health.log); gateway UP token-gated (pid 5242); `gateway_token` provisioned via API (value never logged).
- UI proxy probe: `:3000/api/tasks?XTransformPort=3031` → 200 (28 wired features live).
- TG tokens env-ified, 0 residual, bash -n OK.
- .gitlab-ci.yml added (3 jobs); docs/STATUS.md created; DECISIONS.md D1 reconciled; TESTING.md/README annotated.

## Evidence ledger (2026-11-17 finalize wave)

- verify_at.sh **91/91 PASS / 0 FAIL** (logs/verify_run_finalize.log + verify_run_da0415_final.log) — 84 lama + AT-AU-01..05 + AT-GW-04/05.
- DA-04/15: AuthN :3031 live (unauth 401, health open), gateway per-token bucket, body caps, eval-run usage PoC (da15-usage-poc tokens_in=30/out=4/cost=6.8e-05); UI proxy 200 dua jalur — detail EVIDENCE_DA04_15.md.
- DA-10: 4 halaman baru (Uplink/Registry/Kampus AI/Secrets) + schedule CRUD UI e2e + kampus-chat route fix — EVIDENCE_DA10.md.
- DA-11: requirements.lock 9/9 hash real; pandas/sqlalchemy drop; 9 curl|bash fix — EVIDENCE_DA11.md.
- DA-13+01: 10.656 LOC quarantine; trio fix; pytest 552/29/0 real — EVIDENCE_DA13.md + DhaherOS/docs/STATUS.md.
- DA-14: loopback binds (ss probe), env whitelist + killpg (orphan probe 0), docker timeout/reaper dry-run, PermissionEngine gate — EVIDENCE_DA14.md.
- DA-17: drill 7/7 DRILL-PASS diregenerasi (ops/da17_drill.log terkommit; scripts/da17_drill.sh dibangun ulang); lesson gateway/db-swap + stale-WAL di MAINTENANCE_LOG.
- Self-audit suite: 8/8 PASS, eval-run 11ca0776 real (battery finalize).
