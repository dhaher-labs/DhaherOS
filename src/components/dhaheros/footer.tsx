"use client";

/**
 * DhaherOS Control Center — sticky footer.
 * Tagline + port + AT count + run + live WIB time.
 */
import * as React from "react";

function useClock() {
  const [now, setNow] = React.useState<string>("");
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
  return now;
}

export function Footer() {
  const time = useClock();
  return (
    <footer
      className="mt-auto border-t border-border/60 bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/60"
      role="contentinfo"
    >
      <div className="mx-auto flex w-full max-w-[1400px] flex-col items-start gap-1 px-3 py-2.5 text-[11px] text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p className="font-mono">
          <span className="text-emerald-400">DhaherOS</span> Control Plane •{" "}
          <span className="text-foreground/80">:3031</span> •{" "}
          <span className="text-foreground/80">57 ATs PASS</span> •{" "}
          <span className="text-foreground/60">blackhornet→DhaherOS</span>{" "}
          <span className="rounded bg-emerald-500/10 px-1 py-0.5 font-semibold text-emerald-400">
            run-33
          </span>
        </p>
        <p className="font-mono tabular-nums">
          WIB <span className="text-foreground/80">{time}</span>
        </p>
      </div>
    </footer>
  );
}
