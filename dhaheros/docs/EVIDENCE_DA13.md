# EVIDENCE — DA-13 Dead-Code Quarantine + DA-01 Python Test Re-baseline (DhaherOS legacy repo)

- Task ID: 2-c (batch 2, parallel), role: python-dead-code-engineer
- Repo scope: `/home/z/my-project/DhaherOS` (legacy Python repo; lowercase `dhaheros` untouched except this file)
- Date: 2026-11-17 · Environment: Python 3.12 (venv `/home/z/.venv`), pytest 9.0.2
- Git state: **all changes UNCOMMITTED** (no git commit/push/fetch/stash executed)
- Total archived: **24 files, 10,656 LOC** → `DhaherOS/archive/dead_code_20261117/`

---

## 1. DA-13a — Quarantine proof list (proof before move)

Method per candidate: repo-wide `rg` (all file types, `--glob '!*.pyc'`) for the bare module name. Proof = zero hits outside the file itself / sibling quarantine candidates / pure-docstring-doc mentions. Cross-checked against pytest collection: no `pytest.ini/setup.cfg/tox.ini`, no `[tool.pytest.ini_options]` in `pyproject.toml` → default `python_files` (`test_*.py`, `*_test.py`) does not match `*_tests.py`, so selftests were never collected by the suite or CI (`.gitlab-ci.yml` python job runs `pytest -q tests` only).

### 1a. `*_tool.py` twins — 9 files, 4,331 LOC (kept: `file_tool.py` — LIVE, imported by `src/agent_tools/__init__.py:10` and the `file.py` compat shim)

| File (moved from) | LOC | Zero-reference proof (rg hits outside file & quarantine set) |
|---|---|---|
| `src/agent_tools/browser_tool.py` → `archive/dead_code_20261117/src/agent_tools/` | 628 | Only docstring/comment mentions in `src/browser/stealth.py` (explains "browser_tool was unimportable") + historical `PLAN.md` F4 row. No import/call site. |
| `src/agent_tools/channel_tool.py` | 526 | Zero hits anywhere. |
| `src/agent_tools/code_tool.py` | 390 | Only self-hits (its own `compile()` filename strings). |
| `src/agent_tools/docker_tool.py` | 569 | Zero hits. |
| `src/agent_tools/memory_tool.py` | 561 | Only self-hit (its own metadata string). |
| `src/agent_tools/search_tool.py` | 550 | Zero hits. |
| `src/agent_tools/shell_tool.py` | 344 | Only hit: `rust/crates/bh-mcp-bridge/src/tool_bridge.rs` — a local Rust **test fixture function** named `shell_tool`, unrelated to this Python module. |
| `src/agent_tools/voice_tool.py` | 644 | Zero hits. |
| `src/agent_tools/tradingview_tool.py` | 119 | Zero hits (no twin pair; standalone orphan). |

Live equivalents confirmed imported by `src/agent_tools/__init__.py` (lines 9–17): `shell.py`, `file_tool.py`, `browser.py`, `search.py`, `code.py`, `docker.py`, `voice.py`, `memory.py`, `channel.py`.

### 1b. Unreachable selftests — 15 files, 6,325 LOC (entire `tests/selftests/` package moved)

| File | LOC | Zero-reference proof |
|---|---|---|
| `tests/selftests/colony_tests_ecosystem_tests.py` | 1812 | Referenced only by intra-package siblings. |
| `tests/selftests/thinking_tests.py` | 792 | Zero hits anywhere. |
| `tests/selftests/memory_tests.py` | 568 | Zero hits. |
| `tests/selftests/colony_evolution_tests.py` | 557 | Intra-package only (uses `selftest_support`). |
| `tests/selftests/ui_tests.py` | 513 | Intra-package only. |
| `tests/selftests/auto_discovery_tests.py` | 408 | Zero hits. |
| `tests/selftests/colony_types_tests.py` | 346 | Only doc mention: `docs/11-adr/ADR-002-type-system-duality.md` (historical narrative, not code). |
| `tests/selftests/integration_tests.py` | 324 | Intra-package only. |
| `tests/selftests/graph_tests.py` | 247 | Zero hits. |
| `tests/selftests/tools_tests.py` | 237 | Zero hits. |
| `tests/selftests/sandbox_tests.py` | 218 | Zero hits. |
| `tests/selftests/core_tests.py` | 114 | Zero hits. |
| `tests/selftests/config_tests.py` | 112 | Zero hits. |
| `tests/selftests/selftest_support.py` | 71 | Imported only by the 3 sibling selftest files above (all quarantined together). |
| `tests/selftests/__init__.py` | 6 | Package marker; package itself referenced only in docs. |

**Post-move residual-reference sweep:** `rg "(browser_tool|channel_tool|code_tool|docker_tool|memory_tool|search_tool|shell_tool|voice_tool|tradingview_tool)"` and `rg selftests` over the working tree excluding `archive/` → **0 code hits** (remaining hits are doc prose only: `PLAN.md`, `src/browser/stealth.py` docstrings, Rust test-fixture identifier, ADR-002, DEEP_AUDIT_V1 — the latter is a spine doc, not edited).

**Not archived (kept deliberately):** `src/agent_tools/file.py` (11-LOC backward-compat shim re-exporting live `file_tool.FileTool` — outside the named twin/selftest scope; flagged as a future candidate, not deleted to avoid breaking historical importers).

**Move command:** `mkdir -p archive/dead_code_20261117/{src/agent_tools,tests}` + plain `mv`, relative subdir structure preserved (`archive/dead_code_20261117/src/agent_tools/*.py`, `archive/dead_code_20261117/tests/selftests/*.py`).

---

## 2. DA-13b — Fake-success trio fixes (before/after)

### sovereign.py
- **Before:** trading section `except Exception` printed `✅ Pipeline OK (data: <err>)` on any pipeline error; footer hardcoded "Status: PRODUCTION READY"; top-level `except Exception` printed Error but exited **0**.
- **After:** failure prints `❌ TRADING PIPELINE FAIL (<err>)` and appends to a `failures` list; footer prints `DEGRADED — N check(s) failed: trading` (red) only when real failures occurred, else the PRODUCTION READY line; `main()` returns `1` if failures else `0`; `__main__` does `sys.exit(main())` (KeyboardInterrupt → 130, unexpected exception → 1).
- **Real run (2026-11-17 10:46 UTC):** gateway offline, launcher stopped, trading pipeline error `('data')` → footer shows `DEGRADED — 1 check(s) failed: trading`, **exit code 1** (previously exit 0 with fake "Pipeline OK").

### src/integration/unified_launcher.py
- **Audit finding:** `start_all()` swallows every component exception into `results[...] = str(exc)` and `main()` printed "Started N components: ..." unconditionally; if `web_server` failed it entered an idle `while _running: sleep(1)` loop faking a running service; exit code always 0.
- **After:** added `_component_ok()` classifier (result values are `"ok..."` or raw error strings); `main()` now prints `Started N components, M FAILED:` followed by one `✗ name: error` line per failed component; exit code `1` if any component failed; if `web_server` is absent (and not `--tui`) it logs `web_server not running; aborting` and exits 1 instead of looping forever; TUI ImportError → exit 1; `main()` returns int, entrypoint `sys.exit(main())`.
- **Harness verification (stubbed `start_all`, no services started):** failure dict `{"event_bus": "ok", "graph_store": "Exception: boom"}` → prints `Started 1 components, 1 FAILED: ✗ graph_store: Exception: boom`, **exit 1**; all-ok results → `Started 2 components: event_bus, web_server`, **exit 0**.

### scripts/run_mvp_tests.py
- **Before:** bare `except SystemExit: return True` — ANY `sys.exit(<n>)` counted as PASS.
- **After:** `except SystemExit as e` → PASS only for `exit(0)`/`exit(None)`; any other code prints `✗ ... exited with status <code>` and counts as FAIL; modules returning a `(passed, failed, skipped)` tuple with `failed > 0` are now recorded as failures too.
- **Probe verification (temp modules, removed after):** `sys.exit(1)` probe → `✗ Da13 Probe Exit1: exited with status 1`, totals `0/2 passed`, runner exit **1**; tuple `(2,1,0)` probe → `✗ ... reported failures (2p/1f/0s)`. Honest.

---

## 3. Compile + import smoke (real outcomes, post-quarantine)

| Check | Command | Result |
|---|---|---|
| compileall src | `python3 -m compileall -q src archive/dead_code_20261117/src` | **rc=0, no errors** |
| compileall trio | `python3 -m compileall -q sovereign.py scripts/run_mvp_tests.py src/integration/unified_launcher.py` | **rc=0** |
| import `src.agent_tools` + `registry` | `python3 -c "import ..."` | OK |
| import `src.integration.unified_launcher` | `python3 -c "import ..."` | OK |
| import `src.security.permissions` | `python3 -c "import ..."` | OK (module present, untouched — DA-14's wire-or-delete decision not ours) |
| exec-load `sovereign.py` as module | importlib spec load | OK (`main` is callable, returns int) |

Post-move residual sweep: 0 code references to any archived module (see §1).

---

## 4. DA-01 — Python test re-baseline (real numbers)

- Canonical suite: pytest via `tests/` (repo's `test.sh` runs `python3 -m pytest tests/ -q`; CI runs `pytest -q tests`).
- Run (once, post-quarantine, timed): `timeout 600 python3 -m pytest -q --tb=no -p no:cacheprovider`
- **Result: 581 collected → 552 passed, 29 skipped, 0 failed, 0 errors, 14 warnings — wall 7.80s, exit 0** (raw log: `/tmp/da13/pytest_run.log`; re-derivable any time with the same command).
- Warnings: pre-existing `PytestReturnNotNoneWarning` in `tests/test_colony_bridge.py` (tests return bools instead of asserting) — flagged for future cleanup, not blocking green.
- **Recorded in `/home/z/my-project/DhaherOS/docs/STATUS.md`**: Python-ecosystem row updated with dated real numbers + new section "Python re-baseline (DA-01, 2026-11-17)" (supersedes stale 375/22 of 2026-07-04 and unverified 553/28 of 2026-11-03). STATUS.md is the canonical doc per its header; DEEP_AUDIT_V1.md (spine) not edited.

---

## 5. Prohibitions compliance

- No git commit/push/fetch/stash (only `git status`/`git diff --stat` reads). All changes uncommitted.
- Lowercase `/home/z/my-project/dhaheros` untouched except this evidence file.
- `/home/z/blackhornet` never accessed. No cron jobs created. Spine docs (dhaheros PROGRESS/DEEP_AUDIT_V1/EVIDENCE/MAINTENANCE_LOG) untouched.
- Parallel-agent-owned files not modified: `web_server.py`, `mesh_bus*`, `radar*`, `src/agent_tools/shell.py`, `src/security/permissions.py`, `install.sh`, `deploy.sh`, `hermes.sh`, `requirements*.txt`, `pyproject.toml`. (`git status` shows pre-existing modifications by other agents to some of these — not ours.)
- Runtime services untouched (control plane :3031, gateway :3032, UI :3000). Launcher behavior checks used stubbed launchers / unbound ports (1999) — no service started or stopped.

## 6. Caveats / next actions

- `sovereign.py` swarm section emits a pre-existing honest warning: `SwarmOrchestrator.discover_agents` does not exist in `src/swarm/swarm_orchestrator.py` (`rg "def discover_agents"` → 0 hits). Not fixed here (outside trio scope); candidate micro-fix.
- `sovereign.py` trading failure is environmental in-sandbox (market data source unreachable → `('data')` KeyError path) — the honest ❌/DEGRADED/exit-1 output IS the expected fixed behavior.
- `scripts/run_mvp_tests.py` currently discovers **0** `scripts/test_*.py` files (none exist), falls back to nonexistent `test_colony_bridge` → honest 0/1, exit 1. It predates this task; module-population is a separate decision.
- `thinking/**` fully-dead subtree (audit P2) was NOT quarantined — outside DA-13's named scope (twins + selftests).
- `src/agent_tools/file.py` 11-LOC shim kept (see §1b note).
