"use client";

/**
 * Tasks page — left = creation form, right = scrollable task list.
 * Click a task → detail dialog (events timeline + artifacts + state machine).
 * Per-task actions: Hang (only while running) / Resume (only while hung) /
 * Cancel (while running or hung) — all refetch the list and toast the result.
 */
import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Loader2,
  ListChecks,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Terminal,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import {
  api,
  cancelTask,
  DEFAULT_WORKSPACES,
  hangTask,
  idKey,
  qk,
  relTime,
  resumeTask,
  RUNTIMES,
  shortId,
  type Task,
  type TaskState,
} from "./lib";
import {
  EmptyState,
  ErrorBanner,
  Field,
  LoadingRows,
  SCROLL_LIST,
  SectionCard,
  StateBadge,
} from "./ui-bits";
import { TaskDetailDialog } from "./task-detail-dialog";

type TaskAction = "hang" | "resume" | "cancel";

const ACTION_LABEL: Record<TaskAction, string> = {
  hang: "Hang",
  resume: "Resume",
  cancel: "Cancel",
};

/** Tiny honest runtime/budget chips — omitted entirely when data is absent. */
function MetaChip({ label, value }: { label: string; value: string | number }) {
  return (
    <span className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] text-fg-3">
      {label} {value}
    </span>
  );
}

function TaskCard({
  task,
  busyKey,
  onOpen,
  onAction,
}: {
  task: Task;
  busyKey: string | null;
  onOpen: (id: string) => void;
  onAction: (t: Task, action: TaskAction) => void;
}) {
  const busy = (a: TaskAction) => busyKey === `${task.id}:${a}`;
  const canCancel = task.state === "running" || task.state === "hung";

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpen(task.id)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen(task.id);
        }
      }}
      className="glass-card glass-card-hover cursor-pointer p-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-300/50"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-fg">{task.goal}</p>
          <p className="mt-0.5 font-mono text-[10px] text-fg-3">
            {shortId(task.id, 10)} • {task.runtime || "bun"} •{" "}
            {relTime(task.created_at)}
          </p>
        </div>
        <StateBadge state={task.state as TaskState} />
      </div>
      <p className="mt-1.5 truncate font-mono text-[11px] text-fg-2">
        <Terminal className="mr-1 inline size-3 align-[-2px] text-teal-300/80" />
        {task.command}
      </p>

      {/* honest runtime/budget info — rendered only when the plane reports it */}
      {(task.budget_sec != null ||
        task.timeout_sec != null ||
        (task.runtime_used_ms != null && task.runtime_used_ms > 0)) && (
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          {task.timeout_sec != null ? (
            <MetaChip label="timeout" value={`${task.timeout_sec}s`} />
          ) : null}
          {task.budget_sec != null ? (
            <MetaChip label="budget" value={`${task.budget_sec}s`} />
          ) : null}
          {task.runtime_used_ms != null && task.runtime_used_ms > 0 ? (
            <MetaChip label="used" value={`${task.runtime_used_ms}ms`} />
          ) : null}
        </div>
      )}

      {/* per-task actions */}
      {(task.state === "running" || task.state === "hung") && (
        <div
          className="mt-2.5 flex flex-wrap items-center justify-end gap-1.5"
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
        >
          {task.state === "running" ? (
            <Button
              size="sm"
              variant="outline"
              className="hit h-7 border-amber-400/30 bg-amber-400/10 px-2.5 text-amber-300 hover:bg-amber-400/20 hover:text-amber-200"
              disabled={busy("hang")}
              onClick={() => onAction(task, "hang")}
              aria-label={`Hang task ${shortId(task.id, 8)}`}
            >
              {busy("hang") ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Pause className="size-3.5" />
              )}
              Hang
            </Button>
          ) : null}
          {task.state === "hung" ? (
            <Button
              size="sm"
              variant="outline"
              className="hit h-7 border-cyan-400/30 bg-cyan-400/10 px-2.5 text-cyan-300 hover:bg-cyan-400/20 hover:text-cyan-200"
              disabled={busy("resume")}
              onClick={() => onAction(task, "resume")}
              aria-label={`Resume task ${shortId(task.id, 8)}`}
            >
              {busy("resume") ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Play className="size-3.5" />
              )}
              Resume
            </Button>
          ) : null}
          {canCancel ? (
            <Button
              size="sm"
              variant="outline"
              className="hit h-7 border-rose-400/30 bg-rose-400/10 px-2.5 text-rose-300 hover:bg-rose-400/20 hover:text-rose-200"
              disabled={busy("cancel")}
              onClick={() => onAction(task, "cancel")}
              aria-label={`Cancel task ${shortId(task.id, 8)}`}
            >
              {busy("cancel") ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <XCircle className="size-3.5" />
              )}
              Cancel
            </Button>
          ) : null}
        </div>
      )}
    </div>
  );
}

export function TasksTab() {
  const qc = useQueryClient();
  const [form, setForm] = React.useState({
    goal: "",
    workspace: DEFAULT_WORKSPACES[0],
    command: "echo dhaheros > out.txt",
    runtime: "bun",
    timeout_sec: "30",
    budget_sec: "",
  });
  const [creating, setCreating] = React.useState(false);
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [busyKey, setBusyKey] = React.useState<string | null>(null);
  const goalRef = React.useRef<HTMLInputElement>(null);

  const tasks = useQuery<{ count: number; tasks: Task[] }>({
    queryKey: qk.tasks,
    queryFn: async () => {
      const r = await api<{ count: number; tasks: Task[] }>("/api/tasks");
      if (!r.ok || !r.data) throw new Error(r.error || "fetch_failed");
      return r.data;
    },
    refetchInterval: 4_000,
  });

  // Command bar "Buat task" → switch to Tasks page then focus the form.
  React.useEffect(() => {
    const onCreate = () => {
      goalRef.current?.scrollIntoView({ block: "center" });
      goalRef.current?.focus();
    };
    window.addEventListener("dhos:create-task", onCreate);
    return () => window.removeEventListener("dhos:create-task", onCreate);
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.goal.trim() || !form.command.trim()) {
      toast.error("Goal and command are required");
      return;
    }
    setCreating(true);
    try {
      const body: Record<string, unknown> = {
        goal: form.goal.trim(),
        workspace: form.workspace.trim(),
        command: form.command.trim(),
        runtime: form.runtime,
        timeout_sec: Number(form.timeout_sec) || 30,
      };
      if (form.budget_sec.trim()) {
        body.budget_sec = Number(form.budget_sec);
      }
      const r = await api<{ id: string }>("/api/tasks", {
        method: "POST",
        headers: { "x-idempotency-key": idKey("task") },
        body: JSON.stringify(body),
      });
      if (!r.ok || !r.data) throw new Error(r.error || "create_failed");
      toast.success(`Task created — ${shortId(r.data.id, 8)}`);
      setForm((f) => ({ ...f, goal: "", command: "echo dhaheros > out.txt" }));
      qc.invalidateQueries({ queryKey: qk.tasks });
    } catch (e: any) {
      toast.error(`Create failed: ${e?.message || e}`);
    } finally {
      setCreating(false);
    }
  }

  async function runAction(t: Task, action: TaskAction) {
    const fn =
      action === "hang"
        ? hangTask
        : action === "resume"
          ? resumeTask
          : cancelTask;
    setBusyKey(`${t.id}:${action}`);
    try {
      const r: Awaited<ReturnType<typeof fn>> = await fn(t.id);
      if (!r.ok) throw new Error(r.error || "request_failed");
      const note =
        r.data?.note && typeof r.data.note === "string" ? ` — ${r.data.note}` : "";
      toast.success(`${ACTION_LABEL[action]}: ${shortId(t.id, 8)}${note}`);
      qc.invalidateQueries({ queryKey: qk.tasks });
      qc.invalidateQueries({ queryKey: qk.task(t.id) });
    } catch (e: any) {
      toast.error(`${ACTION_LABEL[action]} failed: ${e?.message || e}`);
    } finally {
      setBusyKey(null);
    }
  }

  function openTask(id: string) {
    setSelectedId(id);
    setDialogOpen(true);
  }

  const list = tasks.data?.tasks ?? [];

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
      {/* left — creation form */}
      <SectionCard
        title="Create task"
        description="Dispatch a new goal to the runtime."
        icon={Plus}
      >
        <form onSubmit={submit} className="flex flex-col gap-3">
          <Field label="Goal" htmlFor="task-goal">
            <Input
              id="task-goal"
              ref={goalRef}
              placeholder="e.g. compile and verify dashboard build"
              value={form.goal}
              onChange={(e) => setForm({ ...form, goal: e.target.value })}
            />
          </Field>
          <Field label="Workspace" htmlFor="task-ws" hint="Must exist on disk.">
            <Select
              value={form.workspace}
              onValueChange={(v) => setForm({ ...form, workspace: v })}
            >
              <SelectTrigger id="task-ws" className="w-full">
                <SelectValue placeholder="Select workspace" />
              </SelectTrigger>
              <SelectContent>
                {DEFAULT_WORKSPACES.map((w) => (
                  <SelectItem key={w} value={w}>
                    {w.replace("/home/z/my-project/dhaheros/", "~/dhaheros/")}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Command" htmlFor="task-cmd">
            <Textarea
              id="task-cmd"
              rows={3}
              className="font-mono text-xs"
              value={form.command}
              onChange={(e) => setForm({ ...form, command: e.target.value })}
            />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Runtime" htmlFor="task-rt">
              <Select
                value={form.runtime}
                onValueChange={(v) => setForm({ ...form, runtime: v })}
              >
                <SelectTrigger id="task-rt" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {RUNTIMES.map((r) => (
                    <SelectItem key={r} value={r}>
                      {r}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Timeout (s)" htmlFor="task-to">
              <Input
                id="task-to"
                type="number"
                min={1}
                value={form.timeout_sec}
                onChange={(e) =>
                  setForm({ ...form, timeout_sec: e.target.value })
                }
              />
            </Field>
          </div>
          <Field label="Budget (s)" htmlFor="task-budget" hint="Optional global cap.">
            <Input
              id="task-budget"
              type="number"
              min={1}
              placeholder="leave empty for default"
              value={form.budget_sec}
              onChange={(e) => setForm({ ...form, budget_sec: e.target.value })}
            />
          </Field>
          <Button
            type="submit"
            disabled={creating}
            className="bg-teal-600 text-white hover:bg-teal-500"
          >
            {creating ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Plus className="size-4" />
            )}
            Dispatch task
          </Button>
        </form>
      </SectionCard>

      {/* right — task list */}
      <SectionCard
        title="Tasks"
        description={`${list.length} task${list.length === 1 ? "" : "s"} in the plane.`}
        icon={ListChecks}
        actions={
          <Button
            variant="ghost"
            size="sm"
            aria-label="Refresh tasks"
            className="hit"
            onClick={() => tasks.refetch()}
            disabled={tasks.isFetching}
          >
            <RefreshCw
              className={`size-3.5 ${tasks.isFetching ? "animate-spin" : ""}`}
            />
          </Button>
        }
      >
        {tasks.isLoading ? (
          <LoadingRows rows={5} />
        ) : tasks.isError ? (
          <ErrorBanner
            message={`Cannot reach /api/tasks — ${tasks.error instanceof Error ? tasks.error.message : "unknown"}`}
            onRetry={() => tasks.refetch()}
          />
        ) : list.length === 0 ? (
          <EmptyState
            title="No tasks yet"
            hint="Dispatch a goal on the left and it will appear here."
          />
        ) : (
          <div className={`${SCROLL_LIST} flex flex-col gap-3`}>
            {list.map((t, i) => (
              <div
                key={t.id}
                className={`animate-page-enter stagger-${(i % 6) + 1}`}
              >
                <TaskCard
                  task={t}
                  busyKey={busyKey}
                  onOpen={openTask}
                  onAction={runAction}
                />
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      <TaskDetailDialog
        taskId={selectedId}
        open={dialogOpen}
        onOpenChange={(v) => {
          setDialogOpen(v);
          if (!v) setSelectedId(null);
        }}
      />
    </div>
  );
}
