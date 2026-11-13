"use client";

/**
 * DhaherOS Control Center — small reusable UI bits, restyled for the Dhaher OS
 * glass shell (adapted from Herald OS, MIT © Luke The Dev).
 * StateBadge, EmptyState, LoadingRows, SectionCard, Field, ErrorBanner, MiniStat.
 */
import * as React from "react";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { AlertTriangle, Inbox, Pause } from "lucide-react";
import { STATE_STYLES, type TaskState } from "./lib";

export function StateBadge({ state }: { state: TaskState | string }) {
  const s = (STATE_STYLES as Record<string, (typeof STATE_STYLES)[TaskState]>)[
    state
  ] || {
    badge: "bg-zinc-500/15 text-zinc-300 border-zinc-500/30",
    dot: "bg-zinc-400",
    label: state,
  };
  return (
    <Badge
      variant="outline"
      className={cn("font-mono uppercase tracking-wide", s.badge)}
    >
      {state === "hung" ? (
        // hung = suspend: warn color + pause icon per shell spec
        <Pause className="size-2.5" />
      ) : (
        <span className={cn("size-1.5 rounded-full", s.dot)} />
      )}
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
    <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-white/10 py-10 text-center">
      <Icon className="size-6 text-fg-3" />
      <p className="text-sm font-medium text-fg-2">{title}</p>
      {hint ? <p className="max-w-sm text-xs text-fg-3">{hint}</p> : null}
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
        <div
          key={i}
          className="dhos-shimmer h-16 w-full rounded-xl border border-white/[0.06]"
        />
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
    <Card className={cn("glass-card gap-3 border-0", className)}>
      <CardHeader className="pb-0">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            {Icon ? (
              <span className="grid size-7 place-items-center rounded-lg bg-teal-400/10 text-teal-300">
                <Icon className="size-4" />
              </span>
            ) : null}
            <div>
              {/* section heading = 14px semibold per shell spec */}
              <CardTitle className="text-sm font-semibold text-fg">
                {title}
              </CardTitle>
              {description ? (
                <p className="mt-0.5 text-xs text-fg-2">{description}</p>
              ) : null}
            </div>
          </div>
          {actions ? (
            <div className="flex items-center gap-2">{actions}</div>
          ) : null}
        </div>
      </CardHeader>
      <CardContent className={cn("pt-0", bodyClassName)}>
        {children}
      </CardContent>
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
      <Label htmlFor={htmlFor} className="text-xs font-medium text-fg-2">
        {label}
      </Label>
      {children}
      {hint ? <p className="text-[11px] text-fg-3">{hint}</p> : null}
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
    <div className="flex items-center gap-2 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
      <AlertTriangle className="size-4 shrink-0" />
      <span className="flex-1 break-words">{message}</span>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="rounded-lg border border-rose-300/40 px-2 py-0.5 font-medium text-rose-200 transition hover:bg-rose-400/20"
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
  accent = "text-fg",
}: {
  label: string;
  value: React.ReactNode;
  accent?: string;
}) {
  return (
    <div className="glass-soft rounded-xl px-3 py-2">
      <p className="text-[10px] uppercase tracking-wide text-fg-3">{label}</p>
      <p className={cn("mt-0.5 text-lg font-semibold tabular-nums", accent)}>
        {value}
      </p>
    </div>
  );
}

/** Custom scrollbar utility for long lists (max-h + scroll inside the window). */
export const SCROLL_LIST =
  "max-h-96 overflow-y-auto os-scroll pr-1";
