/**
 * DhaherOS Control Center — shared library.
 * Fetch helper, types, formatters, color maps, query keys.
 *
 * The control plane lives at :3031 behind the Caddy gateway. Every fetch must
 * use a relative path plus the `XTransformPort=3031` query param so the gateway
 * can reverse-proxy to the right upstream. NEVER write `http://localhost:3031`.
 */

// ── fetch helper ──────────────────────────────────────────────────────────────

export interface ApiResult<T> {
  ok: boolean;
  status: number;
  data: T | null;
  error: string | null;
}

/**
 * Relative-path fetch that injects XTransformPort=3031 for the gateway.
 * Pass `path` WITHOUT the port (e.g. "/api/tasks" or "/api/tasks?limit=10").
 */
export async function api<T = any>(
  path: string,
  opts: RequestInit = {},
): Promise<ApiResult<T>> {
  try {
    const sep = path.includes("?") ? "&" : "?";
    const url = `${path}${sep}XTransformPort=3031`;
    const headers: Record<string, string> = {
      Accept: "application/json",
      ...(opts.headers as Record<string, string> | undefined),
    };
    if (opts.body && !headers["Content-Type"] && typeof opts.body === "string") {
      headers["Content-Type"] = "application/json";
    }
    const res = await fetch(url, { ...opts, headers, cache: "no-store" });
    const text = await res.text();
    let parsed: any = null;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      parsed = { raw: text };
    }
    if (!res.ok) {
      const msg =
        (parsed && (parsed.error || parsed.message)) ||
        `${res.status} ${res.statusText}`;
      return { ok: false, status: res.status, data: null, error: String(msg) };
    }
    return { ok: true, status: res.status, data: parsed as T, error: null };
  } catch (e: any) {
    return {
      ok: false,
      status: 0,
      data: null,
      error: e?.message || "network_error",
    };
  }
}

/** Tiny idempotency key generator for POST /api/tasks etc. */
export function idKey(prefix = "ui"): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}

// ── types ─────────────────────────────────────────────────────────────────────

export type TaskState =
  | "planned"
  | "running"
  | "hung"
  | "succeeded"
  | "failed"
  | "cancelled"
  | "uncertain";

/** Response shape for task actions (cancel / hang / resume / reconcile / retry). */
export interface TaskActionResp {
  task?: Task;
  accepted?: boolean;
  note?: string;
  error?: string;
  [k: string]: unknown;
}

export interface Task {
  id: string;
  goal: string;
  workspace: string;
  command: string;
  criteria?: string | null;
  timeout_sec: number | null;
  state: TaskState;
  idempotency_key?: string | null;
  attempt?: number | null;
  budget_sec?: number | null;
  runtime_used_ms?: number | null;
  runtime?: string | null;
  created_at: string;
  updated_at: string;
}

export interface TaskEvent {
  id: number;
  ts: string;
  task_id: string | null;
  type: string;
  payload: Record<string, any>;
}

export interface TaskDetail {
  task: Task;
  events: TaskEvent[];
  artifacts: string[];
  artifacts_dir: string;
  state_machine: string[];
}

export interface Provider {
  name: string;
  protocol: string;
  protocol_version?: string;
  endpoint: string;
  capabilities: string[];
  model_id: string | null;
  has_secret: boolean;
  created_at?: string;
}

export interface ProviderTestResult {
  test: {
    ok: boolean;
    provider: string;
    endpoint: string;
    capability: string;
    reason?: string | null;
    status?: number | null;
    latency_ms?: number | null;
    redirects?: string[];
    final_got_auth?: string | null;
    payload_sha256?: string;
  };
}

export interface KnowledgeSource {
  id: string;
  scope: string;
  path: string;
  status: string;
  source_sha256?: string;
  chunk_count: number;
  purge_status?: string;
  purge_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface KnowledgeSearchResult {
  content: string;
  source_id: string;
  locator?: string;
  sha256?: string;
  untrusted?: boolean;
}

export interface MemoryRecord {
  id: string;
  scope: string;
  label: string;
  subject: string;
  content: string;
  source_ref: string | null;
  created_at: string;
  updated_at: string;
  status: string;
  revoked_at: string | null;
}

export interface Schedule {
  id: string;
  name: string;
  workspace: string;
  command: string;
  interval_sec: number;
  owner_org?: string | null;
  owner_subject?: string | null;
  capability?: string | null;
  timeout_sec?: number | null;
  budget_sec?: number | null;
  enabled: number;
  last_run_at: string | null;
  next_run_at: string | null;
  trigger_count: number;
  created_at: string;
  updated_at: string;
}

export interface SchedulerStatus {
  enabled: boolean;
  schedules: number;
  active: number;
  total_triggers: number;
  ts?: string;
}

export interface OrgRole {
  id: string;
  name: string;
  capabilities: string[];
}
export interface OrgMember {
  id: string;
  subject: string;
  role: string;
}
export interface Org {
  id: string;
  name: string;
  status: string;
  roles: OrgRole[];
  members: OrgMember[];
}

export interface SecretEntry {
  name: string;
  has_value: boolean;
}

// ── formatters ────────────────────────────────────────────────────────────────

export function truncate(s: string, n = 18): string {
  if (!s) return "";
  return s.length > n ? `${s.slice(0, n)}…` : s;
}

export function shortId(id: string, n = 8): string {
  if (!id) return "—";
  return id.slice(0, n);
}

export function relTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return iso;
  const diff = Date.now() - then;
  const abs = Math.abs(diff);
  const future = diff < 0;
  const fmt = (val: number, unit: string) =>
    future ? `in ${val}${unit}` : `${val}${unit} ago`;
  if (abs < 5_000) return "just now";
  if (abs < 60_000) return fmt(Math.round(abs / 1000), "s");
  if (abs < 3_600_000) return fmt(Math.round(abs / 60000), "m");
  if (abs < 86_400_000) return fmt(Math.round(abs / 3_600_000), "h");
  if (abs < 30 * 86_400_000) return fmt(Math.round(abs / 86_400_000), "d");
  return new Date(iso).toISOString().slice(0, 10);
}

export function fmtTs(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toISOString().replace("T", " ").slice(0, 19) + "Z";
}

// ── color maps ───────────────────────────────────────────────────────────────

/**
 * Semantic color map (Dhaher OS shell): ok=mint/emerald, progress=cyan,
 * warn=amber, danger=rose. `hung` is warn-colored and rendered with a pause
 * icon by <StateBadge>.
 */
export const STATE_STYLES: Record<
  TaskState,
  { badge: string; dot: string; label: string }
> = {
  planned: {
    badge: "bg-slate-500/15 text-slate-300 border-slate-500/30",
    dot: "bg-slate-400",
    label: "Planned",
  },
  running: {
    badge: "bg-cyan-500/15 text-cyan-300 border-cyan-500/30",
    dot: "bg-cyan-300 animate-pulse",
    label: "Running",
  },
  hung: {
    badge: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    dot: "bg-amber-300",
    label: "Hung",
  },
  succeeded: {
    badge: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    dot: "bg-emerald-300",
    label: "Succeeded",
  },
  failed: {
    badge: "bg-rose-500/15 text-rose-300 border-rose-500/30",
    dot: "bg-rose-300",
    label: "Failed",
  },
  cancelled: {
    badge: "bg-zinc-500/15 text-zinc-400 border-zinc-500/30",
    dot: "bg-zinc-500",
    label: "Cancelled",
  },
  uncertain: {
    badge: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    dot: "bg-amber-300 animate-pulse",
    label: "Uncertain",
  },
};

export function labelBadgeClasses(label: string): string {
  switch (label) {
    case "user-authored":
      return "bg-sky-500/15 text-sky-300 border-sky-500/30";
    case "agent-derived":
      return "bg-amber-500/15 text-amber-300 border-amber-500/30";
    case "approved":
      return "bg-emerald-500/15 text-emerald-300 border-emerald-500/30";
    default:
      return "bg-zinc-500/15 text-zinc-300 border-zinc-500/30";
  }
}

export function protocolBadgeClasses(protocol: string): string {
  switch (protocol) {
    case "anthropic-messages":
      return "bg-orange-500/15 text-orange-300 border-orange-500/30";
    case "openai-compatible":
      return "bg-emerald-500/15 text-emerald-300 border-emerald-500/30";
    case "http-json":
      return "bg-cyan-500/15 text-cyan-300 border-cyan-500/30";
    default:
      return "bg-zinc-500/15 text-zinc-300 border-zinc-500/30";
  }
}

// ── default workspaces (known to exist from ATs) ──────────────────────────────

export const DEFAULT_WORKSPACES = [
  "/home/z/my-project/dhaheros/workspaces/ws-at01",
  "/home/z/my-project/dhaheros/workspaces/ws-at02",
  "/home/z/my-project/dhaheros/workspaces/ws-sc",
];

export const RUNTIMES = ["bun", "node", "python3"];

export const MEMORY_LABELS = ["user-authored", "agent-derived", "approved"];

export const PROVIDER_PROTOCOLS = [
  "http-json",
  "openai-compatible",
  "anthropic-messages",
];

/**
 * Task actions — POST /api/tasks/:id/(cancel|hang|resume) through the gateway.
 * hang: only valid while running (state → hung); resume: only while hung
 * (state → running). The control plane answers 409 with an `error` body on
 * invalid transitions; callers should surface `result.error` in that case.
 */
export async function cancelTask(id: string): Promise<ApiResult<TaskActionResp>> {
  return api<TaskActionResp>(
    `/api/tasks/${encodeURIComponent(id)}/cancel`,
    { method: "POST" },
  );
}

export async function hangTask(id: string): Promise<ApiResult<TaskActionResp>> {
  return api<TaskActionResp>(
    `/api/tasks/${encodeURIComponent(id)}/hang`,
    { method: "POST" },
  );
}

export async function resumeTask(id: string): Promise<ApiResult<TaskActionResp>> {
  return api<TaskActionResp>(
    `/api/tasks/${encodeURIComponent(id)}/resume`,
    { method: "POST" },
  );
}

// ── query keys (TanStack Query) ──────────────────────────────────────────────

export const qk = {
  health: ["dhos", "health"] as const,
  tasks: ["dhos", "tasks"] as const,
  task: (id: string) => ["dhos", "task", id] as const,
  providers: ["dhos", "providers"] as const,
  sources: ["dhos", "knowledge", "sources"] as const,
  memory: (scope: string) => ["dhos", "memory", scope] as const,
  events: (limit: number) => ["dhos", "events", limit] as const,
  eventsSummary: ["dhos", "events", "summary"] as const,
  schedules: ["dhos", "schedules"] as const,
  schedulerStatus: ["dhos", "scheduler", "status"] as const,
  orgs: ["dhos", "orgs"] as const,
  secrets: ["dhos", "secrets"] as const,
};
