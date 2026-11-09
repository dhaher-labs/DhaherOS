// DhaherOS control plane — persistence (bun:sqlite) + state machine + event log append-only
import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { DATA_DIR } from "./paths";

mkdirSync(DATA_DIR, { recursive: true });

export const db = new Database(`${DATA_DIR}/dhaheros.db`);
db.exec("PRAGMA journal_mode = WAL;");

db.exec(`
CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  goal TEXT NOT NULL,
  workspace TEXT NOT NULL,
  command TEXT NOT NULL,
  criteria TEXT,
  timeout_sec INTEGER NOT NULL DEFAULT 60,
  state TEXT NOT NULL DEFAULT 'planned',
  idempotency_key TEXT UNIQUE,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts TEXT NOT NULL,
  task_id TEXT,
  type TEXT NOT NULL,
  payload TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_events_task ON events(task_id);
CREATE INDEX IF NOT EXISTS idx_events_type ON events(type);
`);

export interface TaskRow {
  id: string;
  goal: string;
  workspace: string;
  command: string;
  criteria: string | null;
  timeout_sec: number;
  state: string;
  idempotency_key: string | null;
  created_at: string;
  updated_at: string;
}

export interface EventRow {
  id: number;
  ts: string;
  task_id: string | null;
  type: string;
  payload: string;
}

// State machine: transisi invalid ditolak (event transition_denied dicatat).
// uncertain = butuh rekonsiliasi (AT-02/AT-04/AT-08); tidak boleh diraih dari state lain yang tak sah.
export const TRANSITIONS: Record<string, string[]> = {
  planned: ["running", "cancelled"],
  running: ["succeeded", "failed", "cancelled", "uncertain"],
  uncertain: [], // rekonsiliasi = pekerjaan slice-2
  succeeded: [],
  failed: [],
  cancelled: [],
};

const now = () => new Date().toISOString();

export function getTask(id: string): TaskRow | null {
  return (db.query("SELECT * FROM tasks WHERE id = ?").get(id) as TaskRow) ?? null;
}

export function listTasks(): TaskRow[] {
  return db.query("SELECT * FROM tasks ORDER BY created_at ASC, id ASC").all() as TaskRow[];
}

export function findTaskByIdempotencyKey(key: string): TaskRow | null {
  return (
    (db.query("SELECT * FROM tasks WHERE idempotency_key = ?").get(key) as TaskRow) ?? null
  );
}

export interface NewTask {
  id: string;
  goal: string;
  workspace: string;
  command: string;
  criteria: string | null;
  timeout_sec: number;
  idempotency_key: string | null;
}

export function insertTask(t: NewTask): void {
  const ts = now();
  db.run(
    "INSERT INTO tasks (id, goal, workspace, command, criteria, timeout_sec, state, idempotency_key, created_at, updated_at) VALUES (?,?,?,?,?,?,'planned',?,?,?)",
    [t.id, t.goal, t.workspace, t.command, t.criteria, t.timeout_sec, t.idempotency_key, ts, ts]
  );
}

export function insertEvent(taskId: string | null, type: string, payload: Record<string, unknown>): void {
  db.run("INSERT INTO events (ts, task_id, type, payload) VALUES (?,?,?,?)", [
    now(),
    taskId,
    type,
    JSON.stringify(payload),
  ]);
}

export function listEvents(opts: { taskId?: string; type?: string; limit?: number }): EventRow[] {
  const where: string[] = [];
  const params: string[] = [];
  if (opts.taskId !== undefined) {
    where.push("task_id = ?");
    params.push(opts.taskId);
  }
  if (opts.type !== undefined) {
    where.push("type = ?");
    params.push(opts.type);
  }
  const sql = `SELECT * FROM events ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY id ASC LIMIT ?`;
  params.push(String(opts.limit ?? 500));
  return db.query(sql).all(...params) as EventRow[];
}

// Semua transisi state = event append-only. Return false bila transisi ditolak.
export function transitionTo(
  id: string,
  to: string,
  type: string,
  payload: Record<string, unknown>
): boolean {
  const t = getTask(id);
  if (!t) {
    insertEvent(id, "transition_denied", { reason: "task_not_found", to });
    return false;
  }
  const allowed = TRANSITIONS[t.state] ?? [];
  if (!allowed.includes(to)) {
    insertEvent(id, "transition_denied", { from: t.state, to, attempted_type: type });
    return false;
  }
  db.run("UPDATE tasks SET state = ?, updated_at = ? WHERE id = ?", [to, now(), id]);
  insertEvent(id, type, { ...payload, from: t.state, to });
  return true;
}

// Recovery saat boot (AT-02): running → uncertain + event recovery. Tidak ada sukses palsu.
export function recoverRunningTasks(): number {
  const rows = db.query("SELECT id FROM tasks WHERE state = 'running'").all() as { id: string }[];
  for (const r of rows) {
    db.run("UPDATE tasks SET state = 'uncertain', updated_at = ? WHERE id = ?", [now(), r.id]);
    insertEvent(r.id, "recovery", {
      from: "running",
      to: "uncertain",
      reason:
        "service restart: aliveness proses tidak diketahui; state tidak dipalsukan sukses (AT-02); butuh rekonsiliasi",
    });
  }
  return rows.length;
}
