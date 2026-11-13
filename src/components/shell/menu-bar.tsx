"use client";

/**
 * Dhaher OS shell — top menu bar (h-9, glass, full width).
 * Left: mobile nav trigger + Dhaher mark + bold page name.
 * Right: command-bar search button, control-plane health StatusDot with
 * "CP :3031" + status, and a hydration-safe WIB clock (Asia/Jakarta, 1s).
 */
import * as React from "react";
import {
  HEALTH_DOT,
  HEALTH_LABEL,
  healthState,
  useControlPlaneHealth,
} from "@/components/dhaheros/health";
import { cn } from "@/lib/utils";
import { Menu, Search } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { DhaherMark } from "./dhaher-mark";
import { pageDef } from "./pages";
import { SidebarNavList } from "./sidebar";
import { useShell } from "./shell-context";

/** WIB clock — renders a placeholder until mounted (hydration-safe). */
function WibClock() {
  const [now, setNow] = React.useState<string | null>(null);
  React.useEffect(() => {
    const tick = () => {
      try {
        setNow(
          new Intl.DateTimeFormat("en-GB", {
            timeZone: "Asia/Jakarta",
            hour12: false,
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          }).format(new Date()),
        );
      } catch {
        setNow(new Date().toUTCString().slice(17, 25));
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <span className="hidden font-mono text-[11px] tabular-nums text-fg-2 sm:inline">
      <span className="text-fg-3">WIB</span>{" "}
      <span className="text-fg">{now ?? "--:--:--"}</span>
    </span>
  );
}

function CpHealthIndicator() {
  const health = useControlPlaneHealth();
  const hs = healthState(health);
  return (
    <span
      className="flex items-center gap-1.5"
      aria-label={`Control plane ${HEALTH_LABEL[hs]}`}
      title={
        health.isError
          ? "Control plane unreachable on :3031"
          : `Control plane ${HEALTH_LABEL[hs]} on :3031`
      }
    >
      <span
        aria-hidden="true"
        className={cn("size-2 rounded-full", HEALTH_DOT[hs])}
      />
      <span className="font-mono text-[11px] text-fg-2">
        <span className="text-fg-3">CP</span> :3031
      </span>
      <span className="hidden font-mono text-[11px] text-fg-3 md:inline">
        {HEALTH_LABEL[hs]}
      </span>
    </span>
  );
}

export function MenuBar() {
  const { page, openCommand } = useShell();
  const def = pageDef(page);
  const [navOpen, setNavOpen] = React.useState(false);

  return (
    <header
      role="banner"
      className="glass sticky top-0 z-40 flex h-9 w-full items-center gap-2 px-2 sm:px-3"
    >
      {/* left */}
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          aria-label="Open navigation"
          onClick={() => setNavOpen(true)}
          className="hit grid size-7 place-items-center rounded-lg text-fg-2 transition hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-300/50 md:hidden"
        >
          <Menu className="size-4" />
        </button>
        <DhaherMark className="size-4.5 shrink-0" />
        <span className="truncate text-[13px] font-bold tracking-tight text-fg">
          {def.label}
        </span>
      </div>

      {/* right */}
      <div className="ml-auto flex items-center gap-2.5 sm:gap-3">
        <button
          type="button"
          aria-label="Open command bar"
          onClick={openCommand}
          className="hit flex size-7 items-center justify-center rounded-lg text-fg-2 transition hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-300/50"
          title="Command bar (Ctrl/Cmd+K)"
        >
          <Search className="size-4" />
        </button>
        <span aria-hidden="true" className="hidden h-4 w-px bg-white/10 sm:block" />
        <CpHealthIndicator />
        <span aria-hidden="true" className="hidden h-4 w-px bg-white/10 sm:block" />
        <WibClock />
      </div>

      {/* mobile navigation drawer */}
      <Sheet open={navOpen} onOpenChange={setNavOpen}>
        <SheetContent
          side="left"
          className="glass w-64 border-white/10 p-0 [&>button]:text-white/70"
        >
          <SheetHeader className="hairline-b flex items-center gap-2 px-4 py-3">
            <SheetTitle className="flex items-center gap-2 text-sm font-bold text-fg">
              <DhaherMark className="size-5" />
              Dhaher OS
            </SheetTitle>
          </SheetHeader>
          <div className="os-scroll max-h-[calc(100dvh-64px)] overflow-y-auto p-3">
            <SidebarNavList onNavigate={() => setNavOpen(false)} />
          </div>
        </SheetContent>
      </Sheet>
    </header>
  );
}
