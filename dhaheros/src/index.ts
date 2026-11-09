// DhaherOS control plane — REST API (Bun.serve), port 3031 hardcoded, zero external deps.
// Boot: recovery running→uncertain (AT-02), event service_boot.
import { existsSync, statSync } from "node:fs";
import path from "node:path";
import {
  PORT,
  WS_ROOT,
  DEFAULT_TIMEOUT,
  MAX_TIMEOUT,
  isInside,
  commandPathViolations,
} from "./paths";
import {
  getTask,
  listTasks,
  listEvents,
  insertTask,
  insertEvent,
  findTaskByIdempotencyKey,
  recoverRunningTasks,
  TRANSITIONS,
} from "./db";
import { runTask, requestCancel, artifactsDir, listArtifacts } from "./executor";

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
  `[dhaheros-control-plane] listening on :${PORT} | recovery: ${recovered} task running→uncertain`
);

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

  const id = crypto.randomUUID();
  insertTask({
    id,
    goal,
    workspace: wsResolved,
    command,
    criteria,
    timeout_sec: timeout_sec as number,
    idempotency_key: idem,
  });
  insertEvent(id, "task_created", {
    goal,
    workspace: wsResolved,
    command,
    criteria,
    timeout_sec,
    idempotency_key: idem,
  });

  // eksekusi async — API langsung balas dengan task state=planned/running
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

async function handle(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const p = url.pathname;
  const method = req.method;

  if (method === "GET" && p === "/api/health") {
    return json({ ok: true, service: "dhaheros-control-plane", port: PORT, ts: now() });
  }

  if (p === "/api/tasks" && method === "POST") return createTask(req);

  if (p === "/api/tasks" && method === "GET") {
    const tasks = listTasks();
    return json({ count: tasks.length, tasks });
  }

  const mDetail = p.match(/^\/api\/tasks\/([^/]+)$/);
  if (mDetail && method === "GET") return taskDetail(decodeURIComponent(mDetail[1]));

  const mCancel = p.match(/^\/api\/tasks\/([^/]+)\/cancel$/);
  if (mCancel && method === "POST") {
    const res = requestCancel(decodeURIComponent(mCancel[1]));
    return json(res.body, res.status);
  }

  if (p === "/api/events" && method === "GET") {
    const taskId = url.searchParams.get("task_id") ?? undefined;
    const type = url.searchParams.get("type") ?? undefined;
    const limit = Number(url.searchParams.get("limit") ?? 200);
    const events = listEvents({
      taskId,
      type,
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
