"use client";

/**
 * Workflows tab — read-only surface for two previously backend-only features
 * (WIRING_MATRIX W-D3/W-D4):
 *   - Workflow templates: GET /api/workflows, detail GET /api/workflows/:id
 *   - Policy bindings (org→scope): GET /api/policy/bindings
 * Deliberately NO editor / run button — creating and running workflows stays
 * owner-gated backend territory. Everything here is fetched live via the
 * relative-path api() proxy (XTransformPort=3031); errors are explicit.
 */
import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  GitBranch,
  Lock,
  RefreshCw,
  ShieldCheck,
  Workflow as WorkflowIcon,
} from "lucide-react";
import {
  api,
  fmtTs,
  qk,
  relTime,
  type PolicyBinding,
  type WorkflowTemplate,
} from "./lib";
import {
  EmptyState,
  ErrorBanner,
  LoadingRows,
  MiniStat,
  SCROLL_LIST,
  SectionCard,
} from "./ui-bits";

export function WorkflowsTab() {
  const [selectedId, setSelectedId] = React.useState<string | null>(null);

  const workflows = useQuery<{ count: number; workflows: WorkflowTemplate[] }>({
    queryKey: qk.workflows,
    queryFn: async () => {
      const r = await api<{ count: number; workflows: WorkflowTemplate[] }>(
        "/api/workflows",
      );
      if (!r.ok || !r.data) throw new Error(r.error || "fetch_failed");
      return r.data;
    },
    refetchInterval: 8_000,
  });

  const bindings = useQuery<{ count: number; bindings: PolicyBinding[] }>({
    queryKey: qk.policyBindings,
    queryFn: async () => {
      const r = await api<{ count: number; bindings: PolicyBinding[] }>(
        "/api/policy/bindings",
      );
      if (!r.ok || !r.data) throw new Error(r.error || "fetch_failed");
      return r.data;
    },
    refetchInterval: 8_000,
  });

  const list = workflows.data?.workflows ?? [];
  const selected =
    list.find((w) => w.id === selectedId || w.name === selectedId) ?? null;
  const bindingList = bindings.data?.bindings ?? [];

  return (
    <div className="flex flex-col gap-4">
      {/* read-only note — no editor by design (owner-gated backend) */}
      <div className="flex items-center gap-2 rounded-xl border border-teal-400/20 bg-teal-400/5 px-3 py-2 text-xs text-teal-200">
        <Lock className="size-3.5 shrink-0" />
        Read-only view. Workflow templates and policy bindings are managed via
        the control-plane API (owner-gated) — no editor here.
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        {/* ---- list ---- */}
        <SectionCard
          title="Workflows"
          description={`${list.length} template${list.length === 1 ? "" : "s"} registered.`}
          icon={WorkflowIcon}
          actions={
            <Button
              variant="ghost"
              size="sm"
              aria-label="Refresh workflows"
              onClick={() => workflows.refetch()}
              disabled={workflows.isFetching}
            >
              <RefreshCw
                className={`size-3.5 ${workflows.isFetching ? "animate-spin" : ""}`}
              />
            </Button>
          }
        >
          {workflows.isLoading ? (
            <LoadingRows rows={3} />
          ) : workflows.isError ? (
            <ErrorBanner
              message={`Cannot reach /api/workflows — ${workflows.error instanceof Error ? workflows.error.message : "unknown"}`}
              onRetry={() => workflows.refetch()}
            />
          ) : list.length === 0 ? (
            <EmptyState
              title="No workflow templates"
              hint="Templates are created via POST /api/workflows (owner-gated)."
            />
          ) : (
            <div className={`${SCROLL_LIST} flex flex-col gap-2`}>
              {list.map((w) => {
                const active = selected?.id === w.id;
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => setSelectedId(w.id)}
                    aria-pressed={active}
                    className={`w-full rounded-lg border p-3 text-left transition ${
                      active
                        ? "border-teal-400/40 bg-teal-400/10"
                        : "border-border/60 bg-card/40 hover:border-teal-400/25 hover:bg-card/60"
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <GitBranch className="size-3.5 shrink-0 text-teal-300" />
                      <span className="font-mono text-sm font-semibold text-foreground">
                        {w.name}
                      </span>
                      <Badge
                        variant="outline"
                        className="border-sky-500/30 bg-sky-500/10 font-mono text-[10px] text-sky-300"
                      >
                        org: {w.org || "—"}
                      </Badge>
                      <Badge
                        variant="secondary"
                        className="font-mono text-[10px]"
                      >
                        {w.steps.length} step
                        {w.steps.length === 1 ? "" : "s"}
                      </Badge>
                      <span className="ml-auto font-mono text-[10px] text-muted-foreground/70">
                        {relTime(w.created_at)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </SectionCard>

        {/* ---- detail (read-only) ---- */}
        <SectionCard
          title="Workflow detail"
          description={
            selected
              ? "Steps run in order; each step carries its required capability."
              : "Select a workflow from the list."
          }
          icon={GitBranch}
        >
          {!selected ? (
            <EmptyState
              title="No workflow selected"
              hint="Click a workflow on the left to inspect its steps."
              icon={GitBranch}
            />
          ) : (
            <div className="flex flex-col gap-3">
              <div className="grid grid-cols-3 gap-2">
                <MiniStat label="steps" value={selected.steps.length} />
                <MiniStat
                  label="org"
                  value={
                    <span className="truncate text-base">{selected.org || "—"}</span>
                  }
                  accent="text-sky-300"
                />
                <MiniStat
                  label="created"
                  value={
                    <span className="text-base">
                      {fmtTs(selected.created_at).slice(0, 10)}
                    </span>
                  }
                />
              </div>
              <div className="rounded-lg border border-border/60 bg-card/40 p-2 font-mono text-[10px] text-muted-foreground/70">
                id: {selected.id}
              </div>
              <div className="flex flex-col gap-1.5">
                {selected.steps.map((s, i) => (
                  <div
                    key={`${s.name}-${i}`}
                    className="rounded-lg border border-border/60 bg-card/40 p-2.5"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-[10px] text-muted-foreground/70">
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      <span className="font-mono text-xs font-semibold text-foreground">
                        {s.name}
                      </span>
                      <Badge
                        variant="outline"
                        className="border-emerald-500/30 bg-emerald-500/10 font-mono text-[10px] text-emerald-300"
                      >
                        {s.capability}
                      </Badge>
                    </div>
                    <p className="mt-1 truncate font-mono text-[11px] text-emerald-300">
                      {s.command}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </SectionCard>
      </div>

      {/* ---- policy bindings (W-D4, read-only) ---- */}
      <SectionCard
        title="Policy bindings"
        description="org → scope pairs that gate workflow runs (deny cross-org/scope)."
        icon={ShieldCheck}
        actions={
          <Button
            variant="ghost"
            size="sm"
            aria-label="Refresh policy bindings"
            onClick={() => bindings.refetch()}
            disabled={bindings.isFetching}
          >
            <RefreshCw
              className={`size-3.5 ${bindings.isFetching ? "animate-spin" : ""}`}
            />
          </Button>
        }
      >
        {bindings.isLoading ? (
          <LoadingRows rows={2} />
        ) : bindings.isError ? (
          <ErrorBanner
            message={`Cannot reach /api/policy/bindings — ${bindings.error instanceof Error ? bindings.error.message : "unknown"}`}
            onRetry={() => bindings.refetch()}
          />
        ) : bindingList.length === 0 ? (
          <EmptyState
            title="No policy bindings"
            hint="Bindings are created via POST /api/policy/bindings (owner-gated)."
            icon={ShieldCheck}
          />
        ) : (
          <div className={`${SCROLL_LIST} flex flex-wrap gap-2`}>
            {bindingList.map((b) => (
              <div
                key={`${b.org}-${b.scope}`}
                className="flex items-center gap-2 rounded-lg border border-border/60 bg-card/40 px-3 py-2"
              >
                <Badge
                  variant="outline"
                  className="border-sky-500/30 bg-sky-500/10 font-mono text-[10px] text-sky-300"
                >
                  {b.org}
                </Badge>
                <span className="text-[11px] text-muted-foreground">→</span>
                <span className="font-mono text-xs text-foreground">
                  {b.scope}
                </span>
                <span className="font-mono text-[10px] text-muted-foreground/60">
                  {relTime(b.created_at)}
                </span>
              </div>
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  );
}
