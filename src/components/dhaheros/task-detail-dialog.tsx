"use client";

/**
 * Task detail dialog — events timeline + artifacts + state machine transitions.
 */
import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import {
  Clock,
  FileText,
  Loader2,
  Pause,
  Play,
  PlayCircle,
  RefreshCw,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import {
  api,
  cancelTask,
  fmtTs,
  hangTask,
  idKey,
  qk,
  relTime,
  resumeTask,
  shortId,
  STATE_STYLES,
  type Task,
  type TaskDetail,
} from "./lib";
import { StateBadge } from "./ui-bits";
import { useQueryClient } from "@tanstack/react-query";

function EventRow({
  type,
  ts,
  payload,
}: {
  type: string;
  ts: string;
  payload: Record<string, any>;
}) {
  return (
    <li className="relative flex gap-3 pb-3 pl-1">
      <span
        className={`mt-1 size-2 shrink-0 rounded-full ${
          type.startsWith("task_") || type === "recovery"
            ? "bg-emerald-400"
            : type.includes("denied") || type.includes("failed")
              ? "bg-red-400"
              : "bg-zinc-400"
        }`}
      />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs font-medium text-foreground">
            {type}
          </span>
          <span className="font-mono text-[10px] text-muted-foreground">
            {fmtTs(ts)} • {relTime(ts)}
          </span>
        </div>
        {payload && Object.keys(payload).length > 0 ? (
          <pre className="mt-1 overflow-x-auto rounded border border-border/40 bg-muted/30 px-2 py-1 font-mono text-[10.5px] leading-relaxed text-muted-foreground">
            {JSON.stringify(payload, null, 2)}
          </pre>
        ) : null}
      </div>
    </li>
  );
}

export function TaskDetailDialog({
  taskId,
  open,
  onOpenChange,
}: {
  taskId: string | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const qc = useQueryClient();

  const detail = useQuery({
    queryKey: qk.task(taskId || "__none__"),
    queryFn: async () => {
      const r = await api<TaskDetail>(`/api/tasks/${taskId}`);
      if (!r.ok || !r.data) throw new Error(r.error || "fetch_failed");
      return r.data;
    },
    enabled: !!taskId && open,
    refetchInterval: 4_000,
  });

  const [actioning, setActioning] = React.useState<string | null>(null);

  async function act(path: string, body: object, okMsg: string) {
    if (!taskId) return;
    setActioning(path);
    try {
      const r = await api(`/api/tasks/${taskId}${path}`, {
        method: "POST",
        body: JSON.stringify(body),
      });
      if (!r.ok) throw new Error(r.error || "request_failed");
      toast.success(okMsg);
      qc.invalidateQueries({ queryKey: qk.task(taskId) });
      qc.invalidateQueries({ queryKey: qk.tasks });
    } catch (e: any) {
      toast.error(`Action failed: ${e?.message || e}`);
    } finally {
      setActioning(null);
    }
  }

  /** hang / resume via the typed helpers in lib.ts (409 errors surfaced). */
  async function runHangResume(kind: "hang" | "resume") {
    if (!taskId) return;
    setActioning(kind);
    try {
      const r =
        kind === "hang" ? await hangTask(taskId) : await resumeTask(taskId);
      if (!r.ok) throw new Error(r.error || "request_failed");
      toast.success(
        kind === "hang" ? "Task hung (suspended)" : "Task resumed",
      );
      qc.invalidateQueries({ queryKey: qk.task(taskId) });
      qc.invalidateQueries({ queryKey: qk.tasks });
    } catch (e: any) {
      toast.error(
        `${kind === "hang" ? "Hang" : "Resume"} failed: ${e?.message || e}`,
      );
    } finally {
      setActioning(null);
    }
  }

  async function runCancel() {
    if (!taskId) return;
    setActioning("cancel");
    try {
      const r = await cancelTask(taskId);
      if (!r.ok) throw new Error(r.error || "request_failed");
      toast.success(
        r.data?.note ? `Cancel sent — ${r.data.note}` : "Task cancelled",
      );
      qc.invalidateQueries({ queryKey: qk.task(taskId) });
      qc.invalidateQueries({ queryKey: qk.tasks });
    } catch (e: any) {
      toast.error(`Cancel failed: ${e?.message || e}`);
    } finally {
      setActioning(null);
    }
  }

  const task: Task | undefined = detail.data?.task;
  const events = detail.data?.events ?? [];
  const artifacts = detail.data?.artifacts ?? [];
  const sm = detail.data?.state_machine ?? [];
  const artifactsDir = detail.data?.artifacts_dir;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88vh] gap-0 overflow-hidden p-0 sm:max-w-2xl">
        <DialogHeader className="border-b border-border/60 px-5 py-3">
          <DialogTitle className="flex items-center gap-2 font-mono text-sm">
            Task
            {task ? (
              <span className="rounded bg-muted px-1.5 py-0.5 text-xs text-foreground">
                {shortId(task.id, 10)}
              </span>
            ) : null}
            {task ? <StateBadge state={task.state} /> : null}
          </DialogTitle>
          <DialogDescription className="text-xs">
            {task ? task.goal : "Loading task…"}
          </DialogDescription>
        </DialogHeader>

        {detail.isLoading || !task ? (
          <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Loading task detail…
          </div>
        ) : detail.isError ? (
          <div className="px-5 py-8 text-sm text-rose-300">
            Failed to load: {String(detail.error)}
          </div>
        ) : (
          <ScrollArea className="max-h-[68vh]">
            <div className="flex flex-col gap-4 px-5 py-4">
              {/* meta grid */}
              <section className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
                <Meta k="runtime" v={task.runtime || "bun"} />
                <Meta k="attempt" v={String(task.attempt ?? "—")} />
                <Meta
                  k="runtime_used"
                  v={task.runtime_used_ms != null ? `${task.runtime_used_ms} ms` : "—"}
                />
                <Meta k="timeout_sec" v={String(task.timeout_sec ?? "—")} />
                <Meta k="budget_sec" v={String(task.budget_sec ?? "—")} />
                <Meta k="created" v={relTime(task.created_at)} />
              </section>

              <div className="rounded-md border border-border/50 bg-muted/20 p-3">
                <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                  workspace
                </p>
                <p className="mt-0.5 break-all font-mono text-xs text-foreground/90">
                  {task.workspace}
                </p>
                <p className="mt-2 text-[10px] uppercase tracking-wide text-muted-foreground">
                  command
                </p>
                <pre className="mt-0.5 overflow-x-auto font-mono text-xs text-emerald-300">
                  {task.command}
                </pre>
                {task.criteria ? (
                  <>
                    <p className="mt-2 text-[10px] uppercase tracking-wide text-muted-foreground">
                      criteria
                    </p>
                    <p className="mt-0.5 text-xs text-foreground/80">
                      {task.criteria}
                    </p>
                  </>
                ) : null}
              </div>

              {/* state machine transitions */}
              <section>
                <h3 className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <ShieldAlert className="size-3.5 text-amber-400" />
                  State machine
                </h3>
                {sm.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No transitions recorded.
                  </p>
                ) : (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {sm.map((s, i) => (
                      <React.Fragment key={`${s}-${i}`}>
                        {i > 0 ? <span className="text-muted-foreground">→</span> : null}
                        <Badge
                          variant="outline"
                          className={`font-mono text-[10px] ${
                            (STATE_STYLES as any)[s]?.badge ||
                            "bg-zinc-500/15 text-zinc-300 border-zinc-500/30"
                          }`}
                        >
                          {s}
                        </Badge>
                      </React.Fragment>
                    ))}
                  </div>
                )}
              </section>

              {/* actions */}
              {task.state === "running" ? (
                <section className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={actioning === "hang"}
                    onClick={() => runHangResume("hang")}
                  >
                    {actioning === "hang" ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Pause className="size-3.5" />
                    )}
                    Hang
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    disabled={actioning === "cancel"}
                    onClick={runCancel}
                  >
                    {actioning === "cancel" ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <XCircle className="size-3.5" />
                    )}
                    Cancel
                  </Button>
                </section>
              ) : null}
              {task.state === "hung" ? (
                <section className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={actioning === "resume"}
                    onClick={() => runHangResume("resume")}
                  >
                    {actioning === "resume" ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Play className="size-3.5" />
                    )}
                    Resume
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    disabled={actioning === "cancel"}
                    onClick={runCancel}
                  >
                    {actioning === "cancel" ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <XCircle className="size-3.5" />
                    )}
                    Cancel
                  </Button>
                </section>
              ) : null}
              {task.state === "uncertain" ? (
                <section className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={actioning === "/reconcile"}
                    onClick={() =>
                      act("/reconcile", { idempotency_key: idKey("rec") }, "Reconcile dispatched")
                    }
                  >
                    {actioning === "/reconcile" ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <ShieldAlert className="size-3.5" />
                    )}
                    Reconcile
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={actioning === "/retry"}
                    onClick={() =>
                      act("/retry", { idempotency_key: idKey("rt") }, "Retry dispatched")
                    }
                  >
                    {actioning === "/retry" ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="size-3.5" />
                    )}
                    Retry
                  </Button>
                </section>
              ) : null}
              {task.state === "failed" || task.state === "cancelled" ? (
                <section className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={actioning === "/retry"}
                    onClick={() =>
                      act("/retry", { idempotency_key: idKey("rt") }, "Retry dispatched")
                    }
                  >
                    {actioning === "/retry" ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <PlayCircle className="size-3.5" />
                    )}
                    Retry
                  </Button>
                </section>
              ) : null}

              <Separator />

              {/* events timeline */}
              <section>
                <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <Clock className="size-3.5 text-emerald-400" />
                  Events timeline
                  <span className="ml-1 text-muted-foreground">
                    ({events.length})
                  </span>
                </h3>
                {events.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No events recorded.
                  </p>
                ) : (
                  <ol className="border-l border-border/50 pl-2">
                    {events.map((e) => (
                      <EventRow
                        key={e.id}
                        type={e.type}
                        ts={e.ts}
                        payload={e.payload}
                      />
                    ))}
                  </ol>
                )}
              </section>

              <Separator />

              {/* artifacts */}
              <section>
                <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <FileText className="size-3.5 text-emerald-400" />
                  Artifacts
                  <span className="ml-1 text-muted-foreground">
                    ({artifacts.length})
                  </span>
                </h3>
                {artifacts.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No artifacts produced.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {artifacts.map((a) => (
                      <Badge
                        key={a}
                        variant="outline"
                        className="font-mono text-[10px] text-foreground/80"
                      >
                        <FileText className="size-3" />
                        {a}
                      </Badge>
                    ))}
                  </div>
                )}
                {artifactsDir ? (
                  <p className="mt-2 break-all font-mono text-[10px] text-muted-foreground/70">
                    {artifactsDir}
                  </p>
                ) : null}
              </section>
            </div>
          </ScrollArea>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Meta({ k, v }: { k: string; v: string }) {
  return (
    <div className="glass-soft rounded-lg px-2 py-1.5">
      <p className="text-[10px] uppercase tracking-wide text-fg-3">{k}</p>
      <p className="mt-0.5 font-mono text-xs text-fg">{v}</p>
    </div>
  );
}
