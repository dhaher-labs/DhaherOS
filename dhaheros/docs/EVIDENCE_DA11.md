# EVIDENCE — DA-11 Python Supply-Chain Hardening (DhaherOS legacy repo)

- Task ID: DA-11 (batch 2, parallel sub-task 2-b), role: supply-chain-engineer
- Repo scope: `/home/z/my-project/DhaherOS` (legacy Python repo; lowercase `dhaheros` untouched except this file)
- Date: 2026-11-17 · Environment: Python 3.12.16 / pip 26.3 (venv `/home/z/.venv`)
- Git state: **all changes UNCOMMITTED** (no git commit/push/fetch/stash executed)
- Note: `git status` also shows modifications owned by other parallel agents (sovereign.py, run_mvp_tests.py, unified_launcher.py, *_tool.py deletions, .gitlab-ci.yml). Those are NOT DA-11 changes.

---

## 1. requirements.lock with hashes

**Before:** `requirements.txt` (11 unpinned range deps) + `pyproject.toml` (same 11 in `[project.dependencies]`). No lock file existed.

**Network reality:** sandbox HAS network. Command run:

```
pip3 download --no-deps -d /tmp/da11dl -r /home/z/my-project/DhaherOS/requirements.txt
→ "Successfully downloaded pydantic requests numpy httpx aiohttp sqlalchemy pyyaml python-dotenv websockets yfinance pandas" (exit 0)
```

**Lock created:** `/home/z/my-project/DhaherOS/requirements.lock`

| Stat | Value |
|---|---|
| Pins (`==`) | 9 |
| With real sha256 hash | 9 (100%) |
| Pending (`# hash: PENDING-OFFLINE`) | 0 — offline fallback not needed |
| Hash source | sha256sum of exact wheel files downloaded from PyPI (never invented) |
| Artifact platform | cp312-cp312-manylinux x86_64 / py3-none-any |

Verification (independent re-hash of artifacts vs lock entries): **9/9 OK** (script exit 0; output trimmed):

```
pydantic==2.14.3: OK   requests==2.34.2: OK   numpy==2.5.5: OK   httpx==0.28.1: OK
aiohttp==3.14.5: OK    pyyaml==6.0.3: OK      python-dotenv==1.2.4: OK
websockets==17.4: OK   yfinance==1.8.0: OK
```

**Honest caveats (documented in the lock header):**
- 1 hash/package = the artifact pip resolved on linux/x86_64 py3.12; other platforms need their own artifact hashes before this lock is the sole install path. sdist hashes pending.
- Lock pins latest-satisfying PyPI versions, which differ from the dev sandbox's installed versions (drift): local env has `pydantic 2.12.5, requests 2.32.5, numpy 2.1.3, aiohttp 3.13.3, python-dotenv 1.2.2, websockets 16.0`, and **no yfinance / no sqlalchemy installed at all** (extra proof of non-usage, §2).
- Transitive deps are not locked (`--no-deps` download); e.g. yfinance pulls pandas transitively.

## 2. pandas / sqlalchemy — DROPPED (proof)

Search across the whole repo (`**/*.py`, incl. excluding nothing — no archive dirs with .py exist):

```
rg "import pandas|from pandas|import sqlalchemy|from sqlalchemy" --glob "**/*.py" → 0 matches
rg "pandas" → 1 hit: tests/selftests/thinking_tests.py: "...Analyze data with pandas" (skill-description STRING, not an import)
rg "sqlalchemy" → 1 hit: src/agents/audit_orchestrator.py — regex PATTERN r"sqlite3\.|sqlalchemy\.|psycopg" used to audit other code (not a dependency)
```

Verdict: **zero real call sites**. Removed from both files:

- `requirements.txt`: deleted `sqlalchemy>=2.0` and `pandas>=2.0.0` (11 → 9 deps)
- `pyproject.toml`: deleted same two entries from `[project.dependencies]`
- `git diff --stat`: `pyproject.toml | 2 --`, `requirements.txt | 2 --`
- Note: yfinance declares pandas as its own dependency, so pandas still arrives transitively if ever needed at runtime; it is simply no longer a direct pin.

## 3. chmod 600 .env / secret env files — NO-OP (honest result)

```
find . -maxdepth 3 -name "*.env*" -not -path "./.git/*"   → (empty)
ls .env*                                                  → no root .env
deeper sweep (no depth limit, incl. *secret*, env.example) → (empty)
```

**0 env/secret files exist in the legacy repo → 0 chmods performed.** Nothing to list; no file contents printed.

## 4. curl|bash install patterns — 9 execution sites fixed

Sweep: `curl … | sh`, `curl … | bash`, `wget -O - | sh` across install.sh, deploy.sh, hermes.sh, scripts/**, swarm-config/**, deploy/**.

Remaining curl uses are only localhost health checks and `curl | python3 -c` JSON parsing in control-plane ops (no remote-script execution).

Fixed to download-then-execute (temp file + execute + cleanup), each file re-validated with `bash -n` (9/9 OK):

| File:line (before) | Pattern removed |
|---|---|
| scripts/bootstrap.sh:63 | `curl -LsSf astral.sh/uv/install.sh \| sh` |
| scripts/bootstrap.sh:74 | same |
| deploy.sh:95 | same |
| install.sh:162 | same + `2>/dev/null \|\| true` (tolerance preserved) |
| swarm-config/dhaher-swarm.sh:181 (inside generated install.sh heredoc) | `curl -fsSL hermes-agent…/install.sh \| bash` |
| swarm-config/install/install_termux.sh:15 | same |
| swarm-config/install/install/install_termux.sh:15 | same |
| swarm-config/install/install_server.sh:13 | same |
| swarm-config/install/install/install_server.sh:13 | same |

Also reworded 3 header doc-comments that *advertised* `curl … | bash` usage (bootstrap.sh:6, deploy.sh:8, install.sh:7) to the two-step form.

Post-fix verification: repo-wide `curl|sh` / `curl|bash` pipe regex now matches only the explanatory comments themselves; `bash -n` output: `OK` × 9 (incl. hermes.sh untouched, syntax valid).

## 5. Installer dedupe

Inventory (sha256 all distinct — no exact dupes among the 10 files):

| File | Verdict |
|---|---|
| install.sh / deploy.sh / hermes.sh / scripts/bootstrap.sh | distinct roles (universal installer / nest deployer / hermes bootstrap / bootstrap) — **kept** |
| scripts/install_termux.sh (205 ln) vs scripts/install_server.sh (94 ln) | full-featured canonical DhaherOS installers — **kept** |
| swarm-config/install/install_termux.sh (50 ln), install_server.sh (65 ln) | canonical swarm installers (current DhaherOS branding) — **kept** |
| swarm-config/install/install/install_termux.sh, …/install_server.sh | **near-exact duplicates** (stale pre-rebrand copies; diff = only `DhaherOS→Hermes`, `~/.bh→~/.hermes`, `JeumpaLLM→ProxyGateLLM` string swaps) — **archived** |

Actions (no deletion):

```
mkdir -p archive/installers_dup
mv swarm-config/install/install/install_termux.sh → archive/installers_dup/install_termux.sh.pre-rebrand
mv swarm-config/install/install/install_server.sh → archive/installers_dup/install_server.sh.pre-rebrand
```

Pointer comment left at each old path (one line, valid script, `bash -n` OK):
`# Archived (DA-11 dedupe): stale pre-rebrand duplicate -> archive/installers_dup/<name>.pre-rebrand (canonical: swarm-config/install/<name>)`

---

## Files changed / added / archived

**Changed (uncommitted):** requirements.txt, pyproject.toml, install.sh, deploy.sh, scripts/bootstrap.sh, swarm-config/dhaher-swarm.sh, swarm-config/install/install_termux.sh, swarm-config/install/install_server.sh — `git diff --stat`: 8 files, +34/−14.

**Added:** requirements.lock (9 pins / 9 hashed); archive/installers_dup/{install_termux,install_server}.sh.pre-rebrand; pointer files at swarm-config/install/install/{install_termux,install_server}.sh.

**Removed:** nothing deleted.

**Out of scope & untouched:** lowercase `/home/z/my-project/dhaheros` code, /home/z/blackhornet, spine docs, parallel-agent Python files (web_server.py, mesh_bus*, radar*, shell.py, permissions.py, *_tool.py, selftest files, sovereign.py, unified_launcher.py, run_mvp_tests.py), platform crontab (note: bootstrap.sh's own *user-level* crontab line predates DA-11 and only runs if the script is executed).

## Next actions
1. On a CI runner, extend requirements.lock with platform wheels (macOS/Windows) + sdist hashes, then enforce `pip install --require-hashes -r requirements.lock`.
2. Periodically re-run `pip download` + sha256 refresh; watch for `websockets==17.4` major bumps breaking `src/ui/websocket_handler.py` (owned elsewhere).
3. If any consumer later genuinely imports pandas/sqlalchemy, re-add as direct pins (lock already proves they're not needed today).
