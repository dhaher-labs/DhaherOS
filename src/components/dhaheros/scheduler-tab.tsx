"use client";

/**
 * Scheduler tab — schedules list + kill-switch + create form + status card.
 */
import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Loader2,
  Plus,
  Power,
  RefreshCw,
  Timer,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  api,
  DEFAULT_WORKSPACES,
  qk,
  relTime,
  type Schedule,
  type SchedulerStatus,
} from "./lib";
import {
  EmptyState,
  ErrorBanner,
  Field,
  LoadingRows,
  MiniStat,
  SCROLL_LIST,
  SectionCard,
} from "./ui-bits";

export function SchedulerTab() {
  const qc = useQueryClient();
  const status = useQuery<SchedulerStatus>({
    queryKey: qk.schedulerStatus,
    queryFn: async () => {
      const r = await api<SchedulerStatus>("/api/scheduler/status");
      if (!r.ok || !r.data) throw new Error(r.error || "fetch_failed");
      return r.data;
    },
    refetchInterval: 3_000,
  });

  const schedules = useQuery<{ count: number; schedules: Schedule[] }>({
    queryKey: qk.schedules,
    queryFn: async () => {
      const r = await api<{ count: number; schedules: Schedule[] }>(
        "/api/schedules",
      );
      if (!r.ok || !r.data) throw new Error(r.error || "fetch_failed");
      return r.data;
    },
    refetchInterval: 5_000,
  });

  const [form, setForm] = React.useState({
    name: "",
    workspace: DEFAULT_WORKSPACES[0],
    command: "echo tick > tick.txt",
    interval_sec: "5",
    capability: "",
    owner_org: "",
    owner_subject: "",
  });
  const [creating, setCreating] = React.useState(false);
  const [toggling, setToggling] = React.useState(false);
  // per-row pending state (W-74/W-75): "t:<id>" enable/disable, "d:<id>" delete
  const [rowBusy, setRowBusy] = React.useState<string | null>(null);

  /** W-74 — POST /api/schedules/:id {enabled:boolean} (endpoint ada di :3031). */
  async function toggleSchedule(id: string, enabled: boolean) {
    setRowBusy(`t:${id}`);
    try {
      const r = await api(`/api/schedules/${encodeURIComponent(id)}`, {
        method: "POST",
        body: JSON.stringify({ enabled }),
      });
      if (!r.ok) throw new Error(r.error || "toggle_failed");
      toast.success(enabled ? "Schedule enabled" : "Schedule paused");
      qc.invalidateQueries({ queryKey: qk.schedules });
      qc.invalidateQueries({ queryKey: qk.schedulerStatus });
    } catch (e: any) {
      toast.error(`Toggle failed: ${e?.message || e}`);
    } finally {
      setRowBusy(null);
    }
  }

  /** W-75 — DELETE /api/schedules/:id (endpoint ada di :3031). */
  async function removeSchedule(id: string, name: string) {
    setRowBusy(`d:${id}`);
    try {
      const r = await api(`/api/schedules/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!r.ok) throw new Error(r.error || "delete_failed");
      toast.success(`Schedule "${name}" deleted`);
      qc.invalidateQueries({ queryKey: qk.schedules });
      qc.invalidateQueries({ queryKey: qk.schedulerStatus });
    } catch (e: any) {
      toast.error(`Delete failed: ${e?.message || e}`);
    } finally {
      setRowBusy(null);
    }
  }

  async function toggleKill(enabled: boolean) {
    setToggling(true);
    try {
      const r = await api("/api/scheduler/kill-switch", {
        method: "POST",
        body: JSON.stringify({ enabled }),
      });
      if (!r.ok) throw new Error(r.error || "toggle_failed");
      toast.success(enabled ? "Scheduler resumed" : "Scheduler halted (kill-switch)");
      qc.invalidateQueries({ queryKey: qk.schedulerStatus });
    } catch (e: any) {
      toast.error(`Toggle failed: ${e?.message || e}`);
    } finally {
      setToggling(false);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim() || !form.command.trim()) {
      toast.error("Name and command are required");
      return;
    }
    setCreating(true);
    try {
      const body: Record<string, unknown> = {
        name: form.name.trim(),
        workspace: form.workspace.trim(),
        command: form.command.trim(),
        interval_sec: Number(form.interval_sec) || 5,
      };
      if (form.capability.trim()) body.capability = form.capability.trim();
      if (form.owner_org.trim()) body.owner_org = form.owner_org.trim();
      if (form.owner_subject.trim())
        body.owner_subject = form.owner_subject.trim();
      const r = await api("/api/schedules", {
        method: "POST",
        body: JSON.stringify(body),
      });
      if (!r.ok) throw new Error(r.error || "create_failed");
      toast.success(`Schedule "${form.name}" created`);
      setForm({ ...form, name: "" });
      qc.invalidateQueries({ queryKey: qk.schedules });
      qc.invalidateQueries({ queryKey: qk.schedulerStatus });
    } catch (e: any) {
      toast.error(`Create failed: ${e?.message || e}`);
    } finally {
      setCreating(false);
    }
  }

  const enabled = status.data?.enabled ?? false;
  const list = schedules.data?.schedules ?? [];

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
      <div className="flex flex-col gap-4">
        {/* kill switch */}
        <SectionCard
          title="Kill switch"
          description="Halt or resume the global scheduler."
          icon={Power}
        >
          <div className="flex items-center justify-between gap-3 rounded-lg border border-border/60 bg-card/40 p-3">
            <div>
              <p className="text-sm font-medium text-foreground">
                Scheduler {enabled ? "enabled" : "halted"}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {enabled
                  ? "Schedules are firing on their intervals."
                  : "All schedule triggers are suspended."}
              </p>
            </div>
            <Switch
              checked={enabled}
              disabled={toggling}
              onCheckedChange={toggleKill}
              aria-label="Scheduler kill switch"
              className={enabled ? "data-[state=checked]:bg-emerald-600" : ""}
            />
          </div>
        </SectionCard>

        {/* status */}
        <SectionCard title="Status" icon={Timer}>
          <div className="grid grid-cols-3 gap-2">
            <MiniStat
              label="schedules"
              value={status.data?.schedules ?? "—"}
              accent="text-emerald-400"
            />
            <MiniStat
              label="active"
              value={status.data?.active ?? "—"}
              accent="text-sky-400"
            />
            <MiniStat
              label="triggers"
              value={status.data?.total_triggers ?? "—"}
              accent="text-foreground"
            />
          </div>
        </SectionCard>

        {/* create */}
        <SectionCard
          title="Create schedule"
          description="Recurring command on an interval."
          icon={Plus}
        >
          <form onSubmit={submit} className="flex flex-col gap-3">
            <Field label="Name" htmlFor="sch-name">
              <Input
                id="sch-name"
                placeholder="e.g. sc-healthcheck"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </Field>
            <Field label="Workspace" htmlFor="sch-ws">
              <Select
                value={form.workspace}
                onValueChange={(v) => setForm({ ...form, workspace: v })}
              >
                <SelectTrigger id="sch-ws" className="w-full">
                  <SelectValue />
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
            <Field label="Command" htmlFor="sch-cmd">
              <Input
                id="sch-cmd"
                className="font-mono text-xs"
                value={form.command}
                onChange={(e) => setForm({ ...form, command: e.target.value })}
              />
            </Field>
            <Field label="Interval (sec)" htmlFor="sch-interval">
              <Input
                id="sch-interval"
                type="number"
                min={1}
                value={form.interval_sec}
                onChange={(e) =>
                  setForm({ ...form, interval_sec: e.target.value })
                }
              />
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Capability" htmlFor="sch-cap">
                <Input
                  id="sch-cap"
                  placeholder="optional"
                  value={form.capability}
                  onChange={(e) =>
                    setForm({ ...form, capability: e.target.value })
                  }
                />
              </Field>
              <Field label="Owner org" htmlFor="sch-org">
                <Input
                  id="sch-org"
                  placeholder="optional"
                  value={form.owner_org}
                  onChange={(e) =>
                    setForm({ ...form, owner_org: e.target.value })
                  }
                />
              </Field>
            </div>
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
              Create schedule
            </Button>
          </form>
        </SectionCard>
      </div>

      <SectionCard
        title="Schedules"
        description={`${list.length} schedule${list.length === 1 ? "" : "s"} defined.`}
        icon={Timer}
        actions={
          <Button
            variant="ghost"
            size="sm"
            aria-label="Refresh schedules"
            onClick={() => schedules.refetch()}
            disabled={schedules.isFetching}
          >
            <RefreshCw
              className={`size-3.5 ${schedules.isFetching ? "animate-spin" : ""}`}
            />
          </Button>
        }
      >
        {schedules.isLoading ? (
          <LoadingRows rows={3} />
        ) : schedules.isError ? (
          <ErrorBanner
            message={`Cannot reach /api/schedules — ${schedules.error instanceof Error ? schedules.error.message : "unknown"}`}
            onRetry={() => schedules.refetch()}
          />
        ) : list.length === 0 ? (
          <EmptyState title="No schedules defined" />
        ) : (
          <div className={`${SCROLL_LIST} flex flex-col gap-2`}>
            {list.map((s) => (
              <div
                key={s.id}
                className="rounded-lg border border-border/60 bg-card/40 p-3"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-sm font-semibold text-foreground">
                    {s.name}
                  </span>
                  <Badge
                    variant="outline"
                    className={
                      s.enabled
                        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                        : "border-zinc-500/30 bg-zinc-500/10 text-zinc-400"
                    }
                  >
                    {s.enabled ? "enabled" : "paused"}
                  </Badge>
                  <Badge variant="secondary" className="font-mono text-[10px]">
                    every {s.interval_sec}s
                  </Badge>
                  {s.capability ? (
                    <Badge variant="outline" className="font-mono text-[10px] text-foreground/70">
                      {s.capability}
                    </Badge>
                  ) : null}
                  <span className="ml-auto font-mono text-[10px] text-muted-foreground">
                    triggers: {s.trigger_count}
                  </span>
                </div>
                <p className="mt-1.5 truncate font-mono text-[11px] text-emerald-300">
                  {s.command}
                </p>
                <p className="mt-1 font-mono text-[10px] text-muted-foreground/70">
                  {s.workspace.replace(
                    "/home/z/my-project/dhaheros/",
                    "~/dhaheros/",
                  )}
                </p>
                <div className="mt-1 flex flex-wrap gap-x-3 font-mono text-[10px] text-muted-foreground/60">
                  <span>last: {relTime(s.last_run_at)}</span>
                  <span>next: {relTime(s.next_run_at)}</span>
                </div>
                {/* W-74/W-75 — per-schedule controls (real endpoints :3031) */}
                <div className="mt-2 flex items-center gap-2 border-t border-white/5 pt-2">
                  <Switch
                    checked={!!s.enabled}
                    disabled={rowBusy !== null}
                    onCheckedChange={(v) => void toggleSchedule(s.id, v)}
                    aria-label={`${s.enabled ? "Disable" : "Enable"} schedule ${s.name}`}
                    className={s.enabled ? "data-[state=checked]:bg-emerald-600" : ""}
                  />
                  <span className="font-mono text-[10px] text-muted-foreground">
                    {rowBusy === `t:${s.id}`
                      ? "menyimpan…"
                      : s.enabled
                        ? "enabled — klik untuk pause"
                        : "paused — klik untuk enable"}
                  </span>
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={rowBusy !== null}
                        aria-label={`Delete schedule ${s.name}`}
                        className="ml-auto text-rose-300 hover:bg-rose-500/10 hover:text-rose-200"
                      >
                        {rowBusy === `d:${s.id}` ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="size-3.5" />
                        )}
                        Delete
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent className="glass border-white/10">
                      <AlertDialogHeader>
                        <AlertDialogTitle className="text-sm text-fg">
                          Delete schedule "{s.name}"?
                        </AlertDialogTitle>
                        <AlertDialogDescription className="text-xs text-fg-2">
                          Tindakan destruktif — schedule dihapus permanen dari
                          control plane :3031 dan tidak akan memicu command
                          lagi. Command: {s.command}
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel className="text-xs">Batal</AlertDialogCancel>
                        <AlertDialogAction
                          onClick={() => void removeSchedule(s.id, s.name)}
                          className="bg-rose-600 text-xs text-white hover:bg-rose-700"
                        >
                          Ya, hapus
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  );
}
