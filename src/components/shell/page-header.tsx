"use client";

/**
 * Dhaher OS shell — page header row pattern (adapted from Herald OS).
 * Left: glass icon tile + 20px semibold title + 12px subtitle.
 * Right: optional actions.
 */
import * as React from "react";

export function PageHeader({
  icon: Icon,
  title,
  subtitle,
  actions,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  subtitle: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <span className="glass-soft grid size-10 place-items-center rounded-xl text-teal-300">
          <Icon className="size-5" />
        </span>
        <div className="leading-tight">
          <h1 className="text-xl font-semibold text-fg">{title}</h1>
          <p className="text-xs text-fg-2">{subtitle}</p>
        </div>
      </div>
      {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
    </div>
  );
}
