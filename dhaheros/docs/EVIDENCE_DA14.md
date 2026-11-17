# EVIDENCE — DA-14: Python security wiring

- Task ID: 2-d (batch 2, parallel) — agent: python-security-engineer
- Date: 2026-11-17
- Repo: `/home/z/my-project/DhaherOS` (all changes UNCOMMITTED; lowercase `dhaheros` spine untouched except this file)
- Audit item: DA-14 in `docs/DEEP_AUDIT_V1.md` ("Python security wiring: web_server/mesh_bus/radar loopback default; shell.py minimal env + group kill; DockerSandbox timeout+reaper; PermissionEngine wire-or-delete")

## Files changed (all by this agent)

| File | Change |
|---|---|
| `src/ui/web_server.py` | Default bind `0.0.0.0:8080` → `127.0.0.1` (env override `DHOS_WEB_BIND`; explicit `host=` arg still wins). CORS `*` removed: loopback `Origin` echoed (`localhost`/`127.0.0.1`/`::1` any port), non-loopback origins get **no** `Access-Control-Allow-Origin` header at all (same-origin enforced by browser). `Vary: Origin` added. `find_free_port` probes loopback. |
| `src/ui/integration.py` | `UIIntegration.start_web/start_all` defaults changed from hardcoded `"0.0.0.0"` to `""` so they defer to the WebServer loopback/env resolution (call-site alignment; otherwise the fix would be silently bypassed). |
| `src/colony/mesh_bus.py` | `_http_listener` bind `0.0.0.0` → `127.0.0.1` default (env `DHOS_MESH_HTTP_BIND`, ctor arg `http_bind`). Optional shared-token check on **all** mesh HTTP endpoints when env `DHOS_MESH_TOKEN` is set: middleware requires `X-Mesh-Token` (constant-time `hmac.compare_digest`); token value never logged. Unset token → no auth check, loopback bind is the protection (documented). |
| `src/colony/radar.py` | `RadarConfig.udp_bind` new field, default `127.0.0.1` (env `DHOS_RADAR_BIND`, e.g. `0.0.0.0` opt-in restores LAN multicast). `_setup_socket` binds the resolved address; loopback bind ⇒ no multicast group membership (LAN multicast reception off by default; loopback unicast signals, static peers, rendezvous still work). |
| `src/agent_tools/shell.py` | (a) child env: was `os.environ.copy()` (full parent env leak) → `build_child_env()` whitelist `PATH, HOME, LANG, TMPDIR` + explicit `env` tool param. (b) process kill: was bare `proc.kill()` → `start_new_session=True` on `create_subprocess_shell` + `os.killpg(os.getpgid(pid), SIGKILL)` on timeout (mirrors `control-plane/src/executor.ts` group-kill; no orphaned grandchildren). (c) PermissionEngine wired as shell command gate (see decision below). |
| `src/sandbox/docker.py` | Timeout now **enforced** in `execute()` (docker-py `exec_run` has no deadline): exec runs via `asyncio.to_thread` + `asyncio.wait_for(effective_timeout)`; on expiry the container is killed+removed and a `timed_out=True` result returned. New `reap_orphan_sandbox_containers()` removes containers labeled `dhaheros-sandbox=1` not registered live in this process (optional `max_age_s` grace, default 300 s, uses `ai_multicolony_created` label); called at the top of every `create()`. Live short-ids tracked in `_LIVE_SANDBOX_CONTAINERS`. |
| `tests/test_da14_python_security.py` | NEW — 30 unit/smoke tests covering every item (see below). |

New environment variables (all optional, nothing breaks unset):

| Env | Default | Meaning |
|---|---|---|
| `DHOS_WEB_BIND` | `127.0.0.1` | Web UI bind address; `0.0.0.0` = explicit opt-in |
| `DHOS_MESH_HTTP_BIND` | `127.0.0.1` | Mesh HTTP listener bind |
| `DHOS_MESH_TOKEN` | unset (no auth) | Shared token required via `X-Mesh-Token` on mesh HTTP endpoints |
| `DHOS_RADAR_BIND` | `127.0.0.1` | Radar UDP listener bind; `0.0.0.0` restores LAN multicast discovery |
| `DHOS_SHELL_ROLE` | unset (gate off) | Policy role for the shell command gate (see below) |

## 1–2. Bind probe (real `ss` output, process started and killed cleanly)

Probe: `src.ui.web_server.WebServer` started as a real process on port 18099 (`/tmp/da14_probes/web_probe.py`, setsid session, SIGKILL to process group afterwards).

**A. Default (no env):**
```
$ ss -tlnp | grep 18099
LISTEN 0      5          127.0.0.1:18099      0.0.0.0:*    users:(("python3",pid=5599,fd=3))
```
CORS against the live server (api path, 503 body is expected — no api_bridge):
```
loopback origin:  HTTP/1.0 503 ...  Access-Control-Allow-Origin: http://127.0.0.1:9999
external origin:  HTTP/1.0 503 ...  (no Access-Control-Allow-Origin header emitted)
```
Kill: `kill -- -<pgid>` → `port closed, process group dead`, `pgrep` finds no probe processes.

**B. Explicit opt-in `DHOS_WEB_BIND=0.0.0.0`:**
```
$ ss -tlnp | grep 18099
LISTEN 0      5            0.0.0.0:18099      0.0.0.0:*    users:(("python3",pid=5652,fd=3))
```
killed cleanly afterwards; no leftover listeners on 18099/18077 at session end.

Radar UDP bind proven by real socket: `ColonyRadar._setup_socket()` → `getsockname() == ('127.0.0.1', port)`, and a real loopback datagram is received; multicast membership is not joined in loopback mode (unit test `TestRadarUdp`).

Mesh HTTP listener proven by a real aiohttp server run in-process (unit test `test_real_listener_loopback_and_token`): binds 127.0.0.1, no/`wrong` token → **401**, correct `X-Mesh-Token` → **200** identity JSON. (Throwaway token generated by `secrets.token_hex`, value not printed.)

## 3. Orphan-process test (real `pgrep` output)

Probe: `ShellTool.execute("sleep 44 & sleep 44; wait", timeout=2)` — the shell plus two background sleeps share one process group because the child is started with `start_new_session=True`.
```
before exec: (none)
exec result: timed_out=True exit_code=-1 stderr='Command timed out after 2s' wall=2.00s
after group-kill: (none)
---pgrep double-check---
confirmed: no orphan sleep processes remain
```
Unit-test equivalents: `TestShellProcessGroup.test_timeout_kills_whole_group_no_orphans` (asserts `pgrep -af "sleep 30\.5"` is empty up to 3 s after timeout) and `test_normal_command_leaves_no_orphans`.

## 4. DockerSandbox timeout + reaper proof (HONEST DRY-RUN)

**Docker daemon is NOT available in this environment** (`docker info` fails; `import docker` → ModuleNotFoundError). The code paths are therefore proven with a fake docker module injected into `sys.modules` (unit tests, real production code exercised end-to-end):

- `test_create_runs_reaper_and_labels_container` — `create()` calls the reaper (`list_calls == 1`), container carries `dhaheros-sandbox=1`, short-id registered live.
- `test_execute_timeout_kills_container` — fake `exec_run` sleeps past the deadline → result `timed_out=True`, `container.killed` and `container.removed` both True, `_container_id` cleared.
- `test_execute_success_before_timeout` — normal exec returns `exit_code=0`, container untouched.
- `test_reaper_removes_only_old_unmanaged_orphans` — old unmanaged orphan removed; fresh orphan skipped by the 300 s grace; live-registered container skipped; unlabeled container not listed by the label filter (fake list honors the filter like the docker daemon does).
- `test_reaper_no_docker_returns_minus1` — without docker SDK the reaper is a no-op returning `-1` (logged warning), so `create()` on a host without docker behaves exactly as before.

Caveat (documented in the reaper docstring): the live-registry protects sandboxes of *this process*; sandboxes owned by *other* live host processes are protected only by the 300 s age grace (`REAP_GRACE_S`). A reaper sweep never runs on a timer — it runs once per `create()` (no platform cron jobs per task constraints).

## 5. PermissionEngine — WIRE OR DELETE decision

**Decision: minimal honest WIRE** (one enforcement call site, default-off).

- Call site: `src/agent_tools/shell.py` → `ShellTool.execute()` command gate, right after the blocked-command safety check, before any process is spawned.
- Activation: **only** when env `DHOS_SHELL_ROLE` names a role from `src.security.permissions.DEFAULT_ROLES` (`admin`/`operator`/`agent`/`viewer`). Unset → gate resolves to `None` and behavior is byte-for-byte unchanged (**default-deny-off**, nothing breaks).
- Semantics: `PermissionEngine.check_access("shell-local", "shell.execute", …)` per the engine's existing RBAC + autonomy policy; denial returns `exit_code=-5`, new error code `1006` ("Command denied by permission policy") and the engine's reason in `stderr`.
- Fail-closed: set-but-unknown role, or a broken policy backend (`get_settings()` raises without `MULTICOLONY_API_JWT_SECRET`) → all shell commands denied with a clear stderr, never fail-open.
- Rationale for wire over archive: the engine is complete, imports cleanly, and provides the RBAC/ABAC semantics the audit asked to preserve; a one-call-site gate with an env switch delivers enforcement value with ~40 lines in `shell.py` and zero risk to existing callers. `permissions.py` itself was NOT modified (stays as-is, unarchived).

**Smoke test (real output, standalone run of the production code path):**
```
$ DHOS_SHELL_ROLE=viewer python3 gate_probe.py
role=viewer: exit_code=-5 stdout='' stderr="Command denied by permission policy: Role 'viewer' does not allow tool 'shell.execute'"
$ DHOS_SHELL_ROLE=admin python3 gate_probe.py
role=admin: exit_code=0 stdout='hi-from-shell' stderr=''
$ (env unset) python3 gate_probe.py
role=unset: exit_code=0 stdout='hi-from-shell' stderr=''
```
Same allow+deny asserted in `TestShellPermissionGate` (viewer deny / admin allow / unknown role fail-closed / default-off).

## Unit test summary

```
$ python3 -m pytest tests/test_da14_python_security.py -v
30 passed in 6.08s
  TestWebBindAndCors ....... 7 passed (bind + CORS echo/omit, real server)
  TestMeshBus .............. 4 passed (bind resolve + real listener 401/401/200)
  TestRadarUdp ............. 4 passed (default/env bind, real UDP socket, unicast recv)
  TestShellChildEnv ........ 3 passed (whitelist, override, no secret leak into child)
  TestShellPermissionGate .. 4 passed (off/deny/allow/fail-closed)
  TestShellProcessGroup .... 2 passed (no orphans after timeout; clean run)
  TestDockerSandboxDryRun .. 6 passed (reaper rules, create, timeout kill, success, destroy)
```
Regression: `tests/colony/test_health_monitor.py` (only pre-existing test file touching these modules) → 10 passed. All 8 modified/new modules import cleanly.

## Compliance

- No git commit/push/fetch/stash performed; all changes uncommitted (`git status` shows only working-tree modifications; other modified files belong to parallel agents — untouched by me).
- No token/secret values printed (test tokens minted via `secrets.token_hex`, discarded).
- `/home/z/blackhornet` untouched; spine docs untouched; no cron jobs; no files of parallel agents touched.
- No long-running processes left behind: both probe rounds and the orphan probe were group-killed and verified by `pgrep`/`ss` (no listeners on probe ports, no probe processes).
