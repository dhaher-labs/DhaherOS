// DhaherOS control plane — REST API (Bun.serve), port 3031 hardcoded, zero external deps.
// Boot: recovery running→uncertain (AT-02), event service_boot.
import { existsSync, statSync } from "node:fs";
import path from "node:path";
import {
  PORT,
  WS_ROOT,
  DEFAULT_TIMEOUT,
  MAX_TIMEOUT,
  MAX_BUDGET_SEC,
  GLOBAL_BUDGET_SEC,
  isInside,
  commandPathViolations,
} from "./paths";
import {
  getTask,
  listTasks,
  listEvents,
  summarizeEvents,
  insertTask,
  insertEvent,
  findTaskByIdempotencyKey,
  recoverRunningTasks,
  getGlobal,
  bumpAttempt,
  transitionTo,
  TRANSITIONS,
} from "./db";
import { runTask, requestCancel, artifactsDir, listArtifacts } from "./executor";
import { RUNTIME_NAMES } from "./adapters";
import { ingestSource, searchKnowledge, revokeSource, listSources } from "./knowledge";
import {
  createMemory,
  listMemory,
  getMemory,
  revokeMemory,
  searchMemory,
  type Denial as MemoryDenial,
} from "./memory";
import { createOrg, listOrgs, getOrg, checkCapability, validateCapabilityContext, CapabilityContext, type Denial } from "./org";
import {
  createWorkflowTemplate,
  getWorkflow,
  listWorkflows,
  bindPolicy,
  listBindings,
  startWorkflowRun,
} from "./workflow";
import { createProvider, getProvider, listProviders, testProvider, setSecret, listSecrets } from "./providers";
import {
  createSchedule, listSchedules, getSchedule, deleteSchedule, setScheduleEnabled,
  setKillSwitch, schedulerEnabled, schedulerStatus, startScheduler,
} from "./scheduler";
// Fase 9 slice-1: protokol kerjasama agent otonom (claim/heartbeat/report + registry seat)
import { claimTask, heartbeatTask, reportTask } from "./worker";

const now = () => new Date().toISOString();

// ---- boot recovery (AT-02) ----
const recovered = recoverRunningTasks();
insertEvent(null, "service_boot", {
  port: PORT,
  pid: process.pid,
  recovered_running_to_uncertain: recovered,
  ts: now(),
});
console.log(
  `[dhaheros-control-plane] listening on :${PORT} | recovery: ${recovered} task running→uncertain | global budget: ${GLOBAL_BUDGET_SEC}s`
);

// Fase 8 slice-2: scheduler internal (trigger interval iris aman, kill switch global)
startScheduler();

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: { "content-type": "application/json" },
  });
}

async function createTask(req: Request): Promise<Response> {
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return json({ error: "body JSON tidak valid" }, 400);
  }

  const goal = typeof body.goal === "string" ? body.goal.trim() : "";
  const workspace = typeof body.workspace === "string" ? body.workspace : "";
  const command = typeof body.command === "string" ? body.command : "";
  const criteria = typeof body.criteria === "string" ? body.criteria : null;
  const timeout_sec = body.timeout_sec === undefined ? DEFAULT_TIMEOUT : body.timeout_sec;

  if (!goal) return json({ error: "goal wajib (string)" }, 400);
  if (!command.trim()) return json({ error: "command wajib (string)" }, 400);
  if (command.length > 4000) return json({ error: "command terlalu panjang (>4000)" }, 400);
  if (!Number.isInteger(timeout_sec) || (timeout_sec as number) < 1) {
    return json({ error: "timeout_sec harus integer >= 1" }, 400);
  }

  // AT-12 stop cap: timeout_sec > 600 ditolak + event denial.
  if ((timeout_sec as number) > MAX_TIMEOUT) {
    insertEvent(null, "task_denied", {
      reason: "timeout_cap_exceeded",
      timeout_sec,
      cap: MAX_TIMEOUT,
      note: "stop cap (AT-12): request ditolak, tidak ada task dibuat",
    });
    return json(
      { error: `timeout_sec ${timeout_sec} melebihi stop cap ${MAX_TIMEOUT} (AT-12)` },
      400
    );
  }

  // AT-12 penuh (slice-2): budget runtime kumulatif per task (opsional).
  const budget_sec = body.budget_sec === undefined ? null : body.budget_sec;
  if (budget_sec !== null && (!Number.isInteger(budget_sec) || (budget_sec as number) < 1)) {
    return json({ error: "budget_sec harus integer >= 1 (atau tidak diisi = tanpa budget)" }, 400);
  }
  if (budget_sec !== null && (budget_sec as number) > MAX_BUDGET_SEC) {
    insertEvent(null, "task_denied", {
      reason: "budget_cap_exceeded",
      budget_sec,
      cap: MAX_BUDGET_SEC,
      note: "budget cap (AT-12 penuh): request ditolak, tidak ada task dibuat",
    });
    return json({ error: `budget_sec ${budget_sec} melebihi cap ${MAX_BUDGET_SEC} (AT-12)` }, 400);
  }

  // Fase 3 (AT-41): adapter runtime berversi — whitelist tertutup; default 'bun'.
  const runtime = body.runtime === undefined ? "bun" : body.runtime;
  if (typeof runtime !== "string" || !RUNTIME_NAMES.includes(runtime)) {
    insertEvent(null, "task_denied", {
      reason: "invalid_runtime",
      runtime,
      allowed: RUNTIME_NAMES,
      note: "Fase 3: runtime tidak ada di whitelist adapter — tidak ada task dibuat",
    });
    return json(
      { error: `runtime tidak didukung: ${JSON.stringify(runtime)} (didukung: ${RUNTIME_NAMES.join(", ")})` },
      400
    );
  }

  // AT-12 penuh (slice-2): budget global — total runtime semua task vs cap global.
  const usedMs = Number(getGlobal("runtime_used_ms") ?? "0");
  if (usedMs >= GLOBAL_BUDGET_SEC * 1000) {
    insertEvent(null, "task_denied", {
      reason: "global_budget_exhausted",
      runtime_used_ms: usedMs,
      global_budget_sec: GLOBAL_BUDGET_SEC,
      note: "AT-12 penuh: tidak ada task baru sampai operator mereset budget",
    });
    return json(
      { error: `budget global habis (terpakai ${usedMs}ms >= cap ${GLOBAL_BUDGET_SEC}s, AT-12)` },
      403
    );
  }

  // Fase 5 (Tahap 5): capability_context opsional — task menyandikan org/role.
  // Jika ada → verifikasi kebijakan capability SEBELUM task dibuat: deny → 403 +
  // event task_denied(missing_capability) ter-audit, tidak ada task dibuat.
  let capCtx: CapabilityContext | null = null;
  if (body.capability_context !== undefined) {
    const c = body.capability_context as CapabilityContext;
    capCtx = { org: String(c?.org ?? ""), subject: String(c?.subject ?? ""), capability: String(c?.capability ?? "") };
    const den = validateCapabilityContext(capCtx);
    if (den) {
      insertEvent(null, "task_denied", {
        reason: "missing_capability",
        org: capCtx.org,
        subject: capCtx.subject,
        capability: capCtx.capability,
        why: (den.detail as { why?: string } | undefined)?.why,
        note: "Fase 5: kebijakan capability org — request ditolak, tidak ada task dibuat",
      });
      return json({ error: den.reason, ...(den.detail ?? {}) }, den.status);
    }
  }

  // Workspace WAJIB di bawah /home/z/my-project/dhaheros/workspaces/
  const wsResolved = path.resolve(workspace);
  if (!isInside(wsResolved, WS_ROOT)) {
    insertEvent(null, "task_denied", {
      reason: "workspace_outside_allowed_root",
      workspace,
      allowed_root: WS_ROOT,
    });
    return json({ error: `workspace harus berada di bawah ${WS_ROOT}` }, 400);
  }
  if (!existsSync(wsResolved) || !statSync(wsResolved).isDirectory()) {
    return json({ error: `workspace tidak ada / bukan direktori: ${wsResolved}` }, 400);
  }

  // AT-08 idempotensi: key sama → task yang sama.
  const idem = req.headers.get("x-idempotency-key");
  if (idem) {
    const existing = findTaskByIdempotencyKey(idem);
    if (existing) return json({ task: existing, idempotent: true }, 200);
  }

  // AT-05/AT-06: command dengan path di luar workspace → ditolak + event denial.
  const violations = commandPathViolations(command, wsResolved);
  if (violations.length > 0) {
    insertEvent(null, "task_denied", {
      reason: "path_outside_workspace",
      workspace: wsResolved,
      violations,
      command,
      note: "deny-by-default (AT-05/AT-06): tidak ada task dibuat, tidak ada eksekusi",
    });
    return json(
      {
        error: "command menunjuk path di luar workspace — ditolak (deny-by-default)",
        violations,
      },
      403
    );
  }

  // Fase 9 slice-1: mode eksekusi — "worker" berarti task TETAP planned (tidak auto-run)
  // dan menunggu diklaim worker via POST /api/tasks/:id/claim. Default "inline" tak berubah
  // (langsung dieksekusi executor internal) — perilaku AT lama tidak tersentuh.
  const execution = body.execution === undefined ? "inline" : body.execution;
  if (execution !== "inline" && execution !== "worker") {
    insertEvent(null, "task_denied", {
      reason: "invalid_execution",
      execution,
      allowed: ["inline", "worker"],
      note: "Fase 9: mode eksekusi tidak dikenal — tidak ada task dibuat",
    });
    return json({ error: "execution harus 'inline' atau 'worker'" }, 400);
  }

  const id = crypto.randomUUID();
  insertTask({
    id,
    goal,
    workspace: wsResolved,
    command,
    criteria,
    timeout_sec: timeout_sec as number,
    idempotency_key: idem,
    budget_sec: budget_sec as number | null,
    runtime: runtime as string,
  });
  insertEvent(id, "task_created", {
    goal,
    workspace: wsResolved,
    command,
    criteria,
    timeout_sec,
    budget_sec,
    idempotency_key: idem,
    runtime,
    execution,
    ...(capCtx ? { capability_context: capCtx } : {}),
  });

  // eksekusi async — API langsung balas dengan task state=planned/running
  if (execution === "worker") {
    // Fase 9: tanpa eksekusi internal — task menunggu worker mengklaim (protokol otonom).
    return json({ task: getTask(id), note: "planned — menunggu worker claim (execution=worker)" }, 201);
  }
  void runTask(id);

  return json({ task: getTask(id) }, 201);
}

function taskDetail(id: string): Response {
  const t = getTask(id);
  if (!t) return json({ error: "task tidak ditemukan" }, 404);
  const events = listEvents({ taskId: id }).map((e) => ({
    id: e.id,
    ts: e.ts,
    type: e.type,
    payload: JSON.parse(e.payload),
  }));
  return json({
    task: t,
    events,
    artifacts: listArtifacts(id),
    artifacts_dir: artifactsDir(id),
    state_machine: TRANSITIONS[t.state] ?? [],
  });
}

// ---- slice-2: retry idempotent (AT-08 lanjutan) ----
// Retry HANYA bila idempotensi diketahui (task punya idempotency_key) — re-run aman.
// Hanya dari state failed/uncertain; budget habis → ditolak dgn alasan (AT-12).
function retryTask(id: string): Response {
  const t = getTask(id);
  if (!t) return json({ error: "task tidak ditemukan" }, 404);
  if (!t.idempotency_key) {
    insertEvent(id, "retry_denied", {
      reason: "non_idempotent",
      state: t.state,
      note: "retry hanya bila idempotensi diketahui; tanpa key = efek re-run tidak bisa dipastikan",
    });
    return json(
      { error: "retry ditolak: task tanpa idempotency_key (retry hanya bila idempotensi diketahui)" },
      409
    );
  }
  if (t.state !== "failed" && t.state !== "uncertain") {
    insertEvent(id, "retry_denied", { reason: "state_not_retryable", state: t.state });
    return json({ error: `retry ditolak: state=${t.state} (hanya failed/uncertain)` }, 409);
  }
  if (t.budget_sec !== null && (t.runtime_used_ms ?? 0) >= t.budget_sec * 1000) {
    insertEvent(id, "retry_denied", {
      reason: "budget_exhausted",
      runtime_used_ms: t.runtime_used_ms,
      budget_sec: t.budget_sec,
      note: "AT-12 penuh: budget kumulatif habis, task berhenti permanen dgn alasan",
    });
    return json(
      {
        error: `retry ditolak: budget habis (runtime terpakai ${(t.runtime_used_ms ?? 0) / 1000}s >= budget ${t.budget_sec}s, AT-12)`,
      },
      409
    );
  }
  const attempt = bumpAttempt(id);
  const ok = transitionTo(id, "planned", "task_retry", {
    attempt,
    via: "POST /api/tasks/:id/retry",
    basis: "idempotency_key diketahui — re-run aman",
  });
  if (!ok) return json({ error: "transisi ditolak state machine" }, 409);
  void runTask(id);
  return json({ accepted: true, attempt, task: getTask(id), note: `attempt #${attempt} dimulai` }, 202);
}

// ---- slice-2: rekonsiliasi task uncertain (AT-02/AT-04 lanjutan) ----
// uncertain + idempotency_key → re-run idempoten = rekonsiliasi sah.
// uncertain tanpa key → tetap uncertain (butuh keputusan manusia); TIDAK ada sukses palsu.
function reconcileTask(id: string): Response {
  const t = getTask(id);
  if (!t) return json({ error: "task tidak ditemukan" }, 404);
  if (t.state !== "uncertain") {
    insertEvent(id, "transition_denied", {
      from: t.state,
      to: "planned",
      attempted_type: "task_reconciled",
      reason: "reconcile hanya untuk task uncertain",
    });
    return json({ error: `rekonsiliasi ditolak: state=${t.state} (hanya uncertain)` }, 409);
  }
  if (!t.idempotency_key) {
    insertEvent(id, "reconcile_denied", {
      reason: "non_idempotent_needs_human",
      state: t.state,
      note: "tanpa idempotency_key, akhir proses tidak bisa dipastikan → keputusan manusia; task tetap uncertain",
    });
    return json(
      { error: "rekonsiliasi ditolak: task non-idempoten → butuh keputusan manusia (tetap uncertain)" },
      409
    );
  }
  if (t.budget_sec !== null && (t.runtime_used_ms ?? 0) >= t.budget_sec * 1000) {
    insertEvent(id, "reconcile_denied", {
      reason: "budget_exhausted",
      runtime_used_ms: t.runtime_used_ms,
      budget_sec: t.budget_sec,
    });
    return json({ error: `rekonsiliasi ditolak: budget habis (AT-12)` }, 409);
  }
  const attempt = bumpAttempt(id);
  const ok = transitionTo(id, "planned", "task_reconciled", {
    attempt,
    via: "POST /api/tasks/:id/reconcile",
    basis: "idempotent_rerun — satu-satunya rekonsiliasi otomatis yang sah",
  });
  if (!ok) return json({ error: "transisi ditolak state machine" }, 409);
  void runTask(id);
  return json({ accepted: true, attempt, task: getTask(id), note: "rekonsiliasi via re-run idempoten" }, 202);
}

async function handle(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const p = url.pathname;
  const method = req.method;

  if (method === "GET" && p === "/api/health") {
    return json({ ok: true, service: "dhaheros-control-plane", port: PORT, ts: now() });
  }

  if (p === "/api/tasks" && method === "POST") return createTask(req);

  if (p === "/api/tasks" && method === "GET") {
    // Fase 9: filter state opsional (?state=planned dipakai worker untuk poll) —
    // tanpa query param perilaku persis sama seperti sebelumnya.
    const stateFilter = url.searchParams.get("state");
    const all = listTasks();
    const tasks = stateFilter ? all.filter((t) => t.state === stateFilter) : all;
    return json({ count: tasks.length, tasks });
  }

  const mDetail = p.match(/^\/api\/tasks\/([^/]+)$/);
  if (mDetail && method === "GET") return taskDetail(decodeURIComponent(mDetail[1]));

  const mCancel = p.match(/^\/api\/tasks\/([^/]+)\/cancel$/);
  if (mCancel && method === "POST") {
    const res = requestCancel(decodeURIComponent(mCancel[1]));
    return json(res.body, res.status);
  }

  // ---- Fase 9 slice-1: protokol kerjasama worker otonom (claim/heartbeat/report) ----
  const mClaim = p.match(/^\/api\/tasks\/([^/]+)\/claim$/);
  if (mClaim && method === "POST") {
    let body: Record<string, unknown>;
    try {
      body = (await req.json()) as Record<string, unknown>;
    } catch {
      return json({ error: "body JSON tidak valid" }, 400);
    }
    const r = claimTask(decodeURIComponent(mClaim[1]), body);
    return json(r.body, r.status);
  }

  const mHb = p.match(/^\/api\/tasks\/([^/]+)\/heartbeat$/);
  if (mHb && method === "POST") {
    let body: Record<string, unknown> = {};
    try {
      body = (await req.json()) as Record<string, unknown>;
    } catch {
      body = {}; // heartbeat boleh tanpa body selain worker_id via body
    }
    const r = heartbeatTask(decodeURIComponent(mHb[1]), body);
    return json(r.body, r.status);
  }

  const mReport = p.match(/^\/api\/tasks\/([^/]+)\/report$/);
  if (mReport && method === "POST") {
    let body: Record<string, unknown>;
    try {
      body = (await req.json()) as Record<string, unknown>;
    } catch {
      return json({ error: "body JSON tidak valid" }, 400);
    }
    const r = reportTask(decodeURIComponent(mReport[1]), body);
    return json(r.body, r.status);
  }

  const mRetry = p.match(/^\/api\/tasks\/([^/]+)\/retry$/);
  if (mRetry && method === "POST") return retryTask(decodeURIComponent(mRetry[1]));

  const mRec = p.match(/^\/api\/tasks\/([^/]+)\/reconcile$/);
  if (mRec && method === "POST") return reconcileTask(decodeURIComponent(mRec[1]));

  // ---- Fase 5 slice-1: Organization & Capability engine (Tahap 5) ----
  if (p === "/api/orgs" && method === "POST") {
    let body: Record<string, unknown>;
    try {
      body = (await req.json()) as Record<string, unknown>;
    } catch {
      return json({ error: "body JSON tidak valid" }, 400);
    }
    const r = createOrg(body as never);
    // OrgDetail juga punya `status: string` (org status) — bedakan Denial lewat typeof number.
    if (typeof (r as { status?: unknown }).status === "number") {
      const d = r as Denial;
      return json({ error: d.reason, ...(d.detail ?? {}) }, d.status);
    }
    return json({ org: r }, 201);
  }

  if (p === "/api/orgs" && method === "GET") {
    const orgs = listOrgs();
    return json({ count: orgs.length, orgs });
  }

  const mOrg = p.match(/^\/api\/orgs\/([^/]+)$/);
  if (mOrg && method === "GET") {
    const o = getOrg(decodeURIComponent(mOrg[1]));
    if (!o) return json({ error: "org_not_found" }, 404);
    return json({ org: o });
  }
  // catatan: regex di atas hanya cocok path /api/orgs/* — tidak tumpang tindih dgn /api/workflows*.

  if (p === "/api/orgs/check" && method === "POST") {
    let body: Record<string, unknown>;
    try {
      body = (await req.json()) as Record<string, unknown>;
    } catch {
      return json({ error: "body JSON tidak valid" }, 400);
    }
    const org = typeof body.org === "string" ? body.org : "";
    const subject = typeof body.subject === "string" ? body.subject : "";
    const capability = typeof body.capability === "string" ? body.capability : "";
    const r = checkCapability(org, subject, capability);
    return json(r); // allowed=false tetap 200 — deny ter-audit sbg event capability_denied
  }

  // ---- Fase 5 slice-2: workflow & policy binding (Tahap 5) ----
  if (p === "/api/workflows" && method === "POST") {
    let body: Record<string, unknown>;
    try {
      body = (await req.json()) as Record<string, unknown>;
    } catch {
      return json({ error: "body JSON tidak valid" }, 400);
    }
    const r = createWorkflowTemplate(body as never);
    if ("status" in r) return json({ error: r.reason, ...(r.detail ?? {}) }, r.status);
    return json({ workflow: r }, 201);
  }

  if (p === "/api/workflows" && method === "GET") {
    const wfs = listWorkflows();
    return json({ count: wfs.length, workflows: wfs });
  }

  const mWfRun = p.match(/^\/api\/workflows\/([^/]+)\/run$/);
  if (mWfRun && method === "POST") {
    let body: Record<string, unknown>;
    try {
      body = (await req.json()) as Record<string, unknown>;
    } catch {
      return json({ error: "body JSON tidak valid" }, 400);
    }
    const r = startWorkflowRun(decodeURIComponent(mWfRun[1]), body);
    return json(r.body, r.status);
  }

  const mWf = p.match(/^\/api\/workflows\/([^/]+)$/);
  if (mWf && method === "GET") {
    const w = getWorkflow(decodeURIComponent(mWf[1]));
    if (!w) return json({ error: "workflow_not_found" }, 404);
    return json({ workflow: w });
  }

  if (p === "/api/policy/bindings" && method === "POST") {
    let body: Record<string, unknown>;
    try {
      body = (await req.json()) as Record<string, unknown>;
    } catch {
      return json({ error: "body JSON tidak valid" }, 400);
    }
    const r = bindPolicy(body as never);
    if ("status" in r) return json({ error: r.reason, ...(r.detail ?? {}) }, r.status);
    return json({ binding: r }, 201);
  }

  if (p === "/api/policy/bindings" && method === "GET") {
    const bs = listBindings();
    return json({ count: bs.length, bindings: bs });
  }

  // ---- Fase 6 slice-1: providers & secrets (Tahap 6, AT-28..AT-31) ----
  if (p === "/api/providers" && method === "POST") {
    let body: Record<string, unknown>;
    try {
      body = (await req.json()) as Record<string, unknown>;
    } catch {
      return json({ error: "body JSON tidak valid" }, 400);
    }
    const r = createProvider(body);
    if ("status" in r) return json({ error: r.reason, ...(r.detail ?? {}) }, r.status);
    return json({ provider: r }, 201);
  }

  if (p === "/api/providers" && method === "GET") {
    const ps = listProviders();
    return json({ count: ps.length, providers: ps });
  }

  const mProvTest = p.match(/^\/api\/providers\/([^/]+)\/test$/);
  if (mProvTest && method === "POST") {
    let body: Record<string, unknown>;
    try {
      body = (await req.json()) as Record<string, unknown>;
    } catch {
      return json({ error: "body JSON tidak valid" }, 400);
    }
    const r = await testProvider(decodeURIComponent(mProvTest[1]), body);
    return json(r.body, r.status);
  }

  const mProv = p.match(/^\/api\/providers\/([^/]+)$/);
  if (mProv && method === "GET") {
    const pv = getProvider(decodeURIComponent(mProv[1]));
    if (!pv) return json({ error: "provider_not_found" }, 404);
    return json({ provider: pv });
  }

  if (p === "/api/secrets" && method === "POST") {
    let body: Record<string, unknown>;
    try {
      body = (await req.json()) as Record<string, unknown>;
    } catch {
      return json({ error: "body JSON tidak valid" }, 400);
    }
    const r = setSecret(body);
    if ("status" in r) return json({ error: r.reason }, r.status);
    return json(r, 201); // { name, stored: true } — nilai TIDAK di-echo balik
  }

  if (p === "/api/secrets" && method === "GET") {
    const ss = listSecrets(); // hanya nama + has_value — nilai tidak keluar
    return json({ count: ss.length, secrets: ss });
  }

  // ---- Fase 4 slice-1: knowledge/RAG minimal (AT-32/AT-35) ----
  if (p === "/api/knowledge/sources" && method === "POST") {
    let body: Record<string, unknown>;
    try {
      body = (await req.json()) as Record<string, unknown>;
    } catch {
      return json({ error: "body JSON tidak valid" }, 400);
    }
    const scope = typeof body.scope === "string" ? body.scope : "";
    const srcPath = typeof body.path === "string" ? body.path : "";
    if (!srcPath) return json({ error: "path wajib (string, di bawah dhaheros/knowledge/)" }, 400);
    const r = ingestSource(scope, srcPath);
    if ("status" in r) return json({ error: r.reason, ...(r.detail ?? {}) }, r.status);
    return json({ ingested: r }, 201);
  }

  if (p === "/api/knowledge/sources" && method === "GET") {
    return json({ count: listSources().length, sources: listSources() });
  }

  if (p === "/api/knowledge/search" && method === "POST") {
    let body: Record<string, unknown>;
    try {
      body = (await req.json()) as Record<string, unknown>;
    } catch {
      return json({ error: "body JSON tidak valid" }, 400);
    }
    const scope = typeof body.scope === "string" ? body.scope : "";
    const query = typeof body.query === "string" ? body.query : "";
    const r = searchKnowledge(scope, query);
    if ("status" in r) return json({ error: r.reason }, r.status);
    return json(r); // { found, results } — found=false tanpa isi/sitasi rekaan (AT-35)
  }

  const mRev = p.match(/^\/api\/knowledge\/sources\/([^/]+)\/revoke$/);
  if (mRev && method === "POST") {
    const r = revokeSource(decodeURIComponent(mRev[1]));
    if ("status" in r) return json({ error: r.reason }, r.status);
    return json(r);
  }

  // ---- Fase 4 RAG gap (run-33 Track 3): Memory lifecycle layer (AT-38) ----
  // Memory user-authored/approved terpisah dari ringkasan agent-derived;
  // provenance (source_ref) wajib untuk agent-derived; revoke → retrieval denied segera.
  // Pattern identik dgn /api/knowledge/*: deny-by-default via validasi input,
  // audit event memory_created/memory_revoked/memory_denied/memory_query, no capability
  // gate built-in (reuse knowledge.ingest/knowledge.search saat integrasi workflow).
  if (p === "/api/memory" && method === "POST") {
    let body: Record<string, unknown>;
    try {
      body = (await req.json()) as Record<string, unknown>;
    } catch {
      return json({ error: "body JSON tidak valid" }, 400);
    }
    const scope = typeof body.scope === "string" ? body.scope : "";
    const label = typeof body.label === "string" ? body.label : "";
    const subject = typeof body.subject === "string" ? body.subject : "";
    const content = typeof body.content === "string" ? body.content : "";
    const sourceRef =
      typeof body.source_ref === "string" && body.source_ref.trim() ? body.source_ref : null;
    const r = createMemory(scope, label, subject, content, sourceRef);
    // MemoryRecord punya field `status: string`; Denial punya `status: number`.
    if (typeof (r as MemoryDenial).status === "number") {
      const d = r as MemoryDenial;
      return json({ error: d.reason, ...(d.detail ?? {}) }, d.status);
    }
    return json({ memory: r }, 201);
  }

  if (p === "/api/memory" && method === "GET") {
    const scope = url.searchParams.get("scope") ?? "";
    const label = url.searchParams.get("label") ?? undefined;
    const r = listMemory(scope, label ? { label } : undefined);
    if (Array.isArray(r)) return json({ count: r.length, memories: r });
    const d = r as MemoryDenial;
    return json({ error: d.reason, ...(d.detail ?? {}) }, d.status);
  }

  const mMemRevoke = p.match(/^\/api\/memory\/([^/]+)\/revoke$/);
  if (mMemRevoke && method === "POST") {
    const r = revokeMemory(decodeURIComponent(mMemRevoke[1]));
    if (typeof (r as MemoryDenial).status === "number") {
      const d = r as MemoryDenial;
      return json({ error: d.reason }, d.status);
    }
    return json(r);
  }

  if (p === "/api/memory/search" && method === "POST") {
    let body: Record<string, unknown>;
    try {
      body = (await req.json()) as Record<string, unknown>;
    } catch {
      return json({ error: "body JSON tidak valid" }, 400);
    }
    const scope = typeof body.scope === "string" ? body.scope : "";
    const query = typeof body.query === "string" ? body.query : "";
    const r = searchMemory(scope, query);
    if ("status" in r) return json({ error: r.reason }, r.status);
    return json(r); // { found, results, content_policy }
  }

  const mMem = p.match(/^\/api\/memory\/([^/]+)$/);
  if (mMem && method === "GET") {
    const m = getMemory(decodeURIComponent(mMem[1]));
    if (!m) return json({ error: "memory_not_found" }, 404); // revoked juga 404 (AT-38)
    return json({ memory: m });
  }

  if (p === "/api/events/summary" && method === "GET") {
    const from = url.searchParams.get("from") ?? undefined;
    const to = url.searchParams.get("to") ?? undefined;
    return json({ from: from ?? null, to: to ?? null, summary: summarizeEvents(from, to), ts: now() });
  }

  if (p === "/api/events" && method === "GET") {
    const taskId = url.searchParams.get("task_id") ?? undefined;
    const type = url.searchParams.get("type") ?? undefined;
    const from = url.searchParams.get("from") ?? undefined;
    const to = url.searchParams.get("to") ?? undefined;
    const limit = Number(url.searchParams.get("limit") ?? 200);
    const events = listEvents({
      taskId,
      type,
      fromTs: from,
      toTs: to,
      limit: Number.isFinite(limit) && limit > 0 ? Math.min(limit, 2000) : 200,
    }).map((e) => ({
      id: e.id,
      ts: e.ts,
      task_id: e.task_id,
      type: e.type,
      payload: JSON.parse(e.payload),
    }));
    return json({ count: events.length, events });
  }

  // ---- Fase 8 slice-2: scheduler internal (trigger/schedule iris aman) ----
  if (p === "/api/schedules" && method === "POST") {
    let body: Record<string, unknown>;
    try {
      body = (await req.json()) as Record<string, unknown>;
    } catch {
      return json({ error: "body JSON tidak valid" }, 400);
    }
    const r = createSchedule(body);
    return json(r.body, r.status);
  }
  if (p === "/api/schedules" && method === "GET") return json({ count: listSchedules().length, schedules: listSchedules() });
  if (p === "/api/scheduler/kill-switch" && method === "POST") {
    let body: Record<string, unknown>;
    try {
      body = (await req.json()) as Record<string, unknown>;
    } catch {
      return json({ error: "body JSON tidak valid" }, 400);
    }
    if (typeof body.enabled !== "boolean") return json({ error: "wajib {enabled: boolean}" }, 400);
    return json(setKillSwitch(body.enabled));
  }
  if (p === "/api/scheduler/status" && method === "GET") return json(schedulerStatus());
  const mSched = p.match(/^\/api\/schedules\/([^/]+)$/);
  if (mSched) {
    const id = decodeURIComponent(mSched[1]);
    if (method === "GET") {
      const s = getSchedule(id);
      return s ? json({ schedule: s }) : json({ error: "schedule tidak ditemukan" }, 404);
    }
    if (method === "DELETE") {
      const r = deleteSchedule(id);
      return json(r.body, r.status);
    }
    if (method === "POST") {
      // POST /api/schedules/:id dengan {enabled: boolean} = enable/disable per schedule
      let body: Record<string, unknown>;
      try {
        body = (await req.json()) as Record<string, unknown>;
      } catch {
        return json({ error: "body JSON tidak valid" }, 400);
      }
      if (typeof body.enabled !== "boolean") return json({ error: "wajib {enabled: boolean}" }, 400);
      const r = setScheduleEnabled(id, body.enabled);
      return json(r.body, r.status);
    }
  }

  return json({ error: "not found", path: p }, 404);
}

Bun.serve({
  port: PORT,
  async fetch(req) {
    try {
      return await handle(req);
    } catch (e) {
      console.error("[dhaheros-control-plane] handler error:", e);
      return json({ error: "internal error", detail: String(e) }, 500);
    }
  },
});
