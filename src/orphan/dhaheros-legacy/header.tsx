"use client";

/**
 * DhaherOS Control Center — sticky header.
 * Logo + tagline + health badge + theme toggle.
 */
import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { useTheme } from "next-themes";
import { Activity, Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
// run-60g: diarsip dari src/components/dhaheros/header.tsx (W-A3, tak ter-mount);
// "./lib" relatif tidak lagi berdampingan — pakai alias ke lib aktif yang dipakai shell.
import { api, qk } from "@/components/dhaheros/lib";

interface HealthResp {
  ok: boolean;
  service?: string;
  port?: number;
  ts?: string;
}

function useHealth() {
  return useQuery({
    queryKey: qk.health,
    queryFn: async () => {
      const r = await api<HealthResp>("/api/health");
      if (!r.ok || !r.data) throw new Error(r.error || "unreachable");
      return r.data;
    },
    refetchInterval: 5_000,
    retry: false,
  });
}

export function Header() {
  const health = useHealth();
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);

  const up = health.isSuccess && !!health.data?.ok;
  const dark = mounted ? resolvedTheme === "dark" : true;

  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="mx-auto flex w-full max-w-[1400px] items-center gap-3 px-3 py-2.5 sm:px-6">
        <div className="flex items-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-lg bg-emerald-500 text-emerald-950 shadow-[0_0_20px_-4px] shadow-emerald-500/50">
            <Activity className="size-5" strokeWidth={2.5} />
          </span>
          <div className="leading-tight">
            <div className="flex items-center gap-2">
              <h1 className="font-mono text-base font-bold tracking-tight text-foreground sm:text-lg">
                DhaherOS
              </h1>
              <span className="hidden rounded bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-400 sm:inline">
                run-33
              </span>
            </div>
            <p className="hidden text-[11px] text-muted-foreground sm:block">
              AI Control &amp; Operations Plane
            </p>
          </div>
        </div>

        <div className="ml-auto flex items-center gap-2">
          <a
            href="#"
            onClick={(e) => e.preventDefault()}
            aria-label="Control plane status"
            className="group flex items-center gap-1.5 rounded-full border border-border/60 bg-card/40 px-2.5 py-1"
            title={
              up
                ? `Control plane healthy — ${health.data?.service} :${health.data?.port}`
                : health.isError
                  ? "Control plane unreachable on :3031"
                  : "Probing control plane…"
            }
          >
            <span
              className={`size-2 rounded-full ${
                up
                  ? "bg-emerald-400 shadow-[0_0_8px_0] shadow-emerald-400/60"
                  : health.isError
                    ? "bg-red-500"
                    : "bg-amber-400 animate-pulse"
              }`}
            />
            <span className="hidden font-mono text-[11px] text-muted-foreground sm:inline">
              {up
                ? `:3031 healthy`
                : health.isError
                  ? `:3031 down`
                  : "probing"}
            </span>
            <Badge
              variant="outline"
              className={`hidden border-0 font-mono text-[10px] md:inline ${
                up
                  ? "bg-emerald-500/10 text-emerald-400"
                  : "bg-red-500/10 text-red-400"
              }`}
            >
              {up ? "LIVE" : "DOWN"}
            </Badge>
          </a>

          <Button
            variant="outline"
            size="icon"
            aria-label="Toggle dark mode"
            className="size-9"
            onClick={() => setTheme(dark ? "light" : "dark")}
          >
            {mounted ? (
              dark ? (
                <Sun className="size-4" />
              ) : (
                <Moon className="size-4" />
              )
            ) : (
              <Moon className="size-4" />
            )}
          </Button>
        </div>
      </div>
    </header>
  );
}
