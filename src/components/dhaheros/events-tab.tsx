"use client";

/**
 * Events tab — live event log + summary cards. Auto-refresh every 5s.
 */
import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Activity, Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import {
  api,
  fmtTs,
  qk,
  relTime,
  shortId,
  type TaskEvent,
} from "./lib";
import {
  EmptyState,
  ErrorBanner,
  MiniStat,
  SCROLL_LIST,
  SectionCard,
} from "./ui-bits";

function eventColor(type: string): string {
  if (type.includes("denied") || type.includes("failed"))
    return "text-red-400";
  if (type.startsWith("task_") || type === "recovery")
    return "text-emerald-400";
  if (type.includes("revoked")) return "text-amber-400";
  return "text-foreground/80";
}

export function EventsTab() {
  const summary = useQuery<{
    summary: { count: number; by_type: Record<string, number> };
  }>({
    queryKey: qk.eventsSummary,
    queryFn: async () => {
      const r = await api<{
        summary: { count: number; by_type: Record<string, number> };
      }>("/api/events/summary");
      if (!r.ok || !r.data) throw new Error(r.error || "fetch_failed");
      return r.data;
    },
    refetchInterval: 5_000,
  });

  const events = useQuery<{ count: number; events: TaskEvent[] }>({
    queryKey: qk.events(100),
    queryFn: async () => {
      const r = await api<{ count: number; events: TaskEvent[] }>(
        "/api/events?limit=100",
      );
      if (!r.ok || !r.data) throw new Error(r.error || "fetch_failed");
      return r.data;
    },
    refetchInterval: 5_000,
  });

  const byType = summary.data?.summary.by_type ?? {};
  const sortedTypes = Object.entries(byType).sort((a, b) => b[1] - a[1]);
  const evts = events.data?.events ?? [];

  async function copyRow(e: TaskEvent) {
    try {
      await navigator.clipboard.writeText(JSON.stringify(e, null, 2));
      toast.success("Event payload copied");
    } catch {
      toast.error("Clipboard unavailable");
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {/* summary cards */}
      <SectionCard
        title="Event summary"
        description="Auto-refreshing every 5s."
        icon={Activity}
        actions={
          <Button
            variant="ghost"
            size="sm"
            aria-label="Refresh events"
            onClick={() => {
              events.refetch();
              summary.refetch();
            }}
            disabled={events.isFetching || summary.isFetching}
          >
            <RefreshCw
              className={`size-3.5 ${events.isFetching || summary.isFetching ? "animate-spin" : ""}`}
            />
          </Button>
        }
      >
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          <MiniStat
            label="total"
            value={summary.data?.summary.count ?? "—"}
            accent="text-emerald-400"
          />
          {sortedTypes.slice(0, 5).map(([t, n]) => (
            <MiniStat key={t} label={t} value={n} />
          ))}
        </div>
        {sortedTypes.length > 6 ? (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {sortedTypes.slice(6).map(([t, n]) => (
              <Badge
                key={t}
                variant="outline"
                className="font-mono text-[10px] text-foreground/70"
              >
                {t} · {n}
              </Badge>
            ))}
          </div>
        ) : null}
      </SectionCard>

      {/* event log */}
      <SectionCard
        title="Live event log"
        description={`${evts.length} most recent events.`}
        icon={Activity}
      >
        {events.isLoading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Loading events…
          </div>
        ) : events.isError ? (
          <ErrorBanner
            message={`Cannot reach /api/events — ${events.error instanceof Error ? events.error.message : "unknown"}`}
            onRetry={() => events.refetch()}
          />
        ) : evts.length === 0 ? (
          <EmptyState title="No events yet" />
        ) : (
          <div className={`${SCROLL_LIST} rounded-md border border-border/40`}>
            <Table>
              <TableHeader className="sticky top-0 z-10 bg-card/95 backdrop-blur">
                <TableRow className="hover:bg-transparent">
                  <TableHead className="h-8 w-[150px] text-[11px]">Time</TableHead>
                  <TableHead className="h-8 w-[90px] text-[11px]">Task</TableHead>
                  <TableHead className="h-8 w-[150px] text-[11px]">Type</TableHead>
                  <TableHead className="h-8 text-[11px]">Payload</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {evts.map((e) => (
                  <TableRow
                    key={e.id}
                    className="cursor-pointer text-xs hover:bg-emerald-500/[0.04]"
                    onClick={() => copyRow(e)}
                    title="Click to copy payload"
                  >
                    <TableCell className="py-1.5 font-mono text-[10px] text-muted-foreground">
                      <div>{fmtTs(e.ts)}</div>
                      <div className="text-[9px] text-muted-foreground/60">
                        {relTime(e.ts)}
                      </div>
                    </TableCell>
                    <TableCell className="py-1.5 font-mono text-[10px] text-muted-foreground">
                      {e.task_id ? shortId(e.task_id, 8) : "—"}
                    </TableCell>
                    <TableCell
                      className={`py-1.5 font-mono text-[11px] ${eventColor(e.type)}`}
                    >
                      {e.type}
                    </TableCell>
                    <TableCell className="py-1.5">
                      <pre className="max-w-[420px] truncate font-mono text-[10px] text-muted-foreground">
                        {JSON.stringify(e.payload)}
                      </pre>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </SectionCard>
    </div>
  );
}
