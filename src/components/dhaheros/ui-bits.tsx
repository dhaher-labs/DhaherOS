"use client";

/**
 * DhaherOS Control Center — small reusable UI bits.
 * StateBadge, EmptyState, LoadingRows, SectionCard, Field, ErrorBanner, MiniStat.
 */
import * as React from "react";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { AlertTriangle, Inbox } from "lucide-react";
import { STATE_STYLES, type TaskState } from "./lib";

export function StateBadge({ state }: { state: TaskState | string }) {
  const s = (STATE_STYLES as any)[state] || {
    badge: "bg-zinc-500/15 text-zinc-300 border-zinc-500/30",
    label: state,
  };
  return (
    <Badge
      variant="outline"
      className={cn("font-mono uppercase tracking-wide", s.badge)}
    >
      <span className={cn("size-1.5 rounded-full", s.dot)} />
      {s.label}
    </Badge>
  );
}

export function EmptyState({
  title = "No data yet",
  hint,
  icon: Icon = Inbox,
}: {
  title?: string;
  hint?: string;
  icon?: React.ComponentType<{ className?: string }>;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border/60 py-10 text-center">
      <Icon className="size-6 text-muted-foreground/60" />
      <p className="text-sm font-medium text-muted-foreground">{title}</p>
      {hint ? (
        <p className="max-w-sm text-xs text-muted-foreground/70">{hint}</p>
      ) : null}
    </div>
  );
}

export function LoadingRows({
  rows = 4,
  className,
}: {
  rows?: number;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className="h-16 w-full" />
      ))}
    </div>
  );
}

export function SectionCard({
  title,
  description,
  icon: Icon,
  actions,
  children,
  className,
  bodyClassName,
}: {
  title: string;
  description?: string;
  icon?: React.ComponentType<{ className?: string }>;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <Card className={cn("gap-3", className)}>
      <CardHeader className="pb-0">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            {Icon ? (
              <span className="grid size-7 place-items-center rounded-md bg-emerald-500/10 text-emerald-400">
                <Icon className="size-4" />
              </span>
            ) : null}
            <div>
              <CardTitle className="text-sm">{title}</CardTitle>
              {description ? (
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {description}
                </p>
              ) : null}
            </div>
          </div>
          {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
        </div>
      </CardHeader>
      <CardContent className={cn("pt-0", bodyClassName)}>{children}</CardContent>
    </Card>
  );
}

export function Field({
  label,
  htmlFor,
  hint,
  children,
}: {
  label: string;
  htmlFor?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label
        htmlFor={htmlFor}
        className="text-xs font-medium text-muted-foreground"
      >
        {label}
      </Label>
      {children}
      {hint ? (
        <p className="text-[11px] text-muted-foreground/70">{hint}</p>
      ) : null}
    </div>
  );
}

export function ErrorBanner({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="flex items-center gap-2 rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
      <AlertTriangle className="size-4 shrink-0" />
      <span className="flex-1 break-words">{message}</span>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="rounded border border-red-400/40 px-2 py-0.5 font-medium text-red-200 hover:bg-red-500/20"
        >
          Retry
        </button>
      ) : null}
    </div>
  );
}

export function MiniStat({
  label,
  value,
  accent = "text-foreground",
}: {
  label: string;
  value: React.ReactNode;
  accent?: string;
}) {
  return (
    <div className="rounded-lg border border-border/60 bg-card/40 px-3 py-2">
      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p className={cn("mt-0.5 text-lg font-semibold tabular-nums", accent)}>
        {value}
      </p>
    </div>
  );
}

/** Custom scrollbar utility for long lists. */
export const SCROLL_LIST =
  "max-h-96 overflow-y-auto pr-1 [scrollbar-width:thin] [scrollbar-color:var(--border)_transparent] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-border [&::-webkit-scrollbar-track]:bg-transparent";
