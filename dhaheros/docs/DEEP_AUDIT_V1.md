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
| DA-01 | Python test re-baseline (run suite, record real numbers; unblock CI python job) | auto | STATUS.md updated from real run output |
| DA-02 | Verifying state + opt-in criteria evaluator (spec above) — **DONE 2026-11-16: 84/84 AT PASS (79 lama + 5 VF baru)** | auto | verify_at.sh 79/79 + 5 new VF ATs PASS; no existing AT regressed |
| DA-03 | Real OS boundary: dedicated UID + bwrap/landlock namespace, realpath workspace admit; demote pattern checks to defense-in-depth | **owner** | bypass PoC fails under new boundary; ATs green |
| DA-04 | AuthN on :3031 (+ rate limit + body cap; UI catch-all routes via :3032 token) | auto | unauth request → 401; UI matrix all green via gateway |
| DA-05 | Rotate 7 TG tokens + purge Git history | **owner** | tokens revoked at Telegram; history rewritten |
| DA-06 | Auto-push governance: pushes require decision_record/approval; remove hook propagation | **owner** | push attempts without approval fail-closed, audited |
| DA-07 | Provision Rust ≥1.85; cargo check + tests once; commit binary path for RtdLauncher | **owner** | cargo check clean; test count recorded in STATUS.md |
| DA-08 | `bh-control` crate: SQLite task table + append-only event log + replay-on-start (D1 strangler-fig step 1) | auto (after DA-07) | restart-recovery drill evidence |
| DA-09 | Wire memory seam: InfinityHost → UdsMemoryClient + rtd_memory_server spawn | auto (after DA-07) | daemon restart preserves thread state |
| DA-10 | UI: mount orphaned nexus/kampus AI-chat + role registry into shell; per-schedule enable/disable/delete + secrets page; route via :3032 | auto | browser-evidenced feature list |
| DA-11 | Supply chain: requirements.lock w/ hashes; drop pandas/sqlalchemy; chmod 600 .env; kill curl|bash; dedupe installers | auto | lockfile committed; installers re-run clean |
| DA-12 | Docs canonization — **DONE 2026-11-16: 14 file, sweep rg 0 stale un-annotated** | auto | grep sweep returns zero stale claims |
| DA-13 | Python dead-code quarantine: archive ~4.4k LOC twins + selftests decision; fix fake-success trio (sovereign/unified_launcher/run_mvp_tests) | auto | imports green; tests green |
| DA-14 | Python security wiring: web_server/mesh_bus/radar loopback default; shell.py minimal env + group kill; DockerSandbox timeout+reaper; PermissionEngine wire-or-delete | auto | bind probe evidence; orphan-process test |
| DA-15 | Gateway fairness (per-token bucket) + body caps + LLM cost accounting pre-egress | auto | rate-limit PoC; cost fields in eval-runs |
| DA-16 | GitLab CI first green run (runner config) | **owner** | pipeline green badge |
| DA-17 | Backup durability: delete cp_raw fallback; sha256 + integrity_check in manifest/restore — **DONE 2026-11-17: fallback cp_raw dihapus (VACUUM INTO gagal = gagal keras); manifest +db_sha256/integrity_check/source_integrity_check; restore fail-closed (manifest+sha+integrity WAJIB sebelum swap); drill 7/7 PASS (tamper+no-manifest ditolak, scratch :3037 boot OK, live recovery dari snapshot); verify_at.sh 84/84 — AT-BK-01/02 tetap hijau** | auto | restore drill evidence — ops/da17_drill.log (7/7 DRILL-PASS) + AT-BK-01/02 PASS |
| DA-18 | Honest self-improvement loop on TS control plane: daily schedule → suite run → auto eval-runs → follow-up task on failure → knowledge ingest (provenance) — **DONE 2026-11-17: schedule 'daily-self-audit' (86400s, capability-gated org-alpha/task.create) hidup + suite 8 probe murah + 1 siklus penuh terbukti (task 20910519, eval-run 6f8c55e4 passed=8 failed=0 real, lesson self-audit ingested dgn provenance)** | auto (after DA-02) | one full cycle evidence in EVIDENCE.md — TERPENUHI (entry wave-3 DA-18) |

## Batch plan (orchestra, 12 roles/run)

1. Next batch: DA-02, DA-12, DA-13, DA-10 (parallel-safe).
2. Following: DA-11, DA-14, DA-17, DA-15, DA-18.
3. Owner-gated queue awaiting decision: DA-03, DA-05, DA-06, DA-07, DA-16 (+ standing DL-34 real-LLM egress, G-BSTACK migration execution planning).

## Evidence ledger (2026-11-15)

- :3031 loopback bind fix — compile recheck OK (both copies); commits a5d3fc5 (working), 2eea600 (public).
- Daemon supervisor + control plane UP (pid 5061, health log ops/daemon_health.log); gateway UP token-gated (pid 5242); `gateway_token` provisioned via API (value never logged).
- UI proxy probe: `:3000/api/tasks?XTransformPort=3031` → 200 (28 wired features live).
- TG tokens env-ified, 0 residual, bash -n OK.
- .gitlab-ci.yml added (3 jobs); docs/STATUS.md created; DECISIONS.md D1 reconciled; TESTING.md/README annotated.
