"use client";

/**
 * Tasks tab — left = creation form, right = scrollable task list.
 * Click a task → detail dialog (events timeline + artifacts + state machine).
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
import { Loader2, ListChecks, Plus, RefreshCw, Terminal } from "lucide-react";
import { toast } from "sonner";
import {
  api,
  DEFAULT_WORKSPACES,
  idKey,
  qk,
  relTime,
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

function TaskCard({
  task,
  onOpen,
}: {
  task: Task;
  onOpen: (id: string) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onOpen(task.id)}
      className="group w-full rounded-lg border border-border/60 bg-card/40 p-3 text-left transition hover:border-emerald-500/40 hover:bg-emerald-500/[0.04] focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-foreground">
            {task.goal}
          </p>
          <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">
            {shortId(task.id, 10)} • {task.runtime || "bun"} •{" "}
            {relTime(task.created_at)}
          </p>
        </div>
        <StateBadge state={task.state as TaskState} />
      </div>
      <p className="mt-1.5 truncate font-mono text-[11px] text-muted-foreground/80">
        <Terminal className="mr-1 inline size-3 align-[-2px] text-emerald-400/80" />
        {task.command}
      </p>
    </button>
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

  const tasks = useQuery<{ count: number; tasks: Task[] }>({
    queryKey: qk.tasks,
    queryFn: async () => {
      const r = await api<{ count: number; tasks: Task[] }>("/api/tasks");
      if (!r.ok || !r.data) throw new Error(r.error || "fetch_failed");
      return r.data;
    },
    refetchInterval: 4_000,
  });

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
            className="bg-emerald-600 text-white hover:bg-emerald-700"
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
          <div className={`${SCROLL_LIST} flex flex-col gap-2`}>
            {list.map((t) => (
              <TaskCard key={t.id} task={t} onOpen={openTask} />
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
