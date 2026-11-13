"use client";

/**
 * Dhaher OS shell — sidebar navigation.
 * Persistent left sidebar inside the main glass window (w-56, hidden <md —
 * on mobile the menu bar opens the same nav list in a Sheet and the dock
 * also navigates). Bottom of sidebar: control-plane health mini-card fed by
 * the live health query (honest probing/down states, nothing invented).
 */
import * as React from "react";
import {
  HEALTH_DOT,
  HEALTH_LABEL,
  healthState,
  useControlPlaneHealth,
} from "@/components/dhaheros/health";
import { cn } from "@/lib/utils";
import { useShell } from "./shell-context";
import { PAGES } from "./pages";

/** Shared nav list used by the desktop sidebar and the mobile Sheet. */
export function SidebarNavList({ onNavigate }: { onNavigate?: () => void }) {
  const { page, navigate } = useShell();
  return (
    <ul className="flex flex-col gap-1" role="list">
      {PAGES.map(({ id, label, icon: Icon }) => {
        const active = page === id;
        return (
          <li key={id}>
            <button
              type="button"
              onClick={() => {
                navigate(id);
                onNavigate?.();
              }}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex h-11 w-full items-center gap-2.5 rounded-xl px-3 text-left text-sm transition",
                active
                  ? "bg-white/[0.08] font-medium text-fg shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)]"
                  : "text-fg-2 hover:bg-white/[0.05] hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-300/50",
              )}
            >
              <Icon
                className={cn(
                  "size-4 shrink-0",
                  active ? "text-teal-300" : "text-fg-3",
                )}
              />
              <span className="truncate">{label}</span>
              {active ? (
                <span
                  aria-hidden="true"
                  className="ml-auto size-1.5 rounded-full bg-teal-300"
                />
              ) : null}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** Mini health card pinned to the bottom of the sidebar. */
function SidebarHealthCard() {
  const health = useControlPlaneHealth();
  const hs = healthState(health);
  return (
    <div className="glass-soft mx-3 mb-3 rounded-xl px-3 py-2.5">
      <div className="flex items-center gap-2">
        <span
          aria-hidden="true"
          className={cn("size-2 shrink-0 rounded-full", HEALTH_DOT[hs])}
        />
        <p className="truncate font-mono text-[11px] text-fg-2">
          {health.data?.service ?? "control-plane"}
        </p>
      </div>
      <p className="mt-1 font-mono text-[10px] text-fg-3">
        {health.isSuccess && health.data?.port
          ? `:${health.data.port} · ${HEALTH_LABEL[hs]}`
          : `:3031 · ${HEALTH_LABEL[hs]}`}
      </p>
    </div>
  );
}

export function Sidebar() {
  return (
    <aside
      role="navigation"
      aria-label="Dhaher OS pages"
      className="hidden w-56 shrink-0 flex-col md:flex"
    >
      <div className="os-scroll flex-1 overflow-y-auto p-3">
        <SidebarNavList />
      </div>
      <div className="hairline-t pt-1 pb-1">
        <SidebarHealthCard />
      </div>
    </aside>
  );
}
