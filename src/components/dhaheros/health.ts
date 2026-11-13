"use client";

/**
 * DhaherOS Control Center — shared control-plane health hook.
 * Polled by the shell menu bar, the sidebar mini-card, and the About page so
 * all health surfaces share one TanStack Query cache entry.
 */
import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { api, qk } from "./lib";

export interface HealthResp {
  ok: boolean;
  service?: string;
  port?: number;
  ts?: string;
  /** "ok" | "degraded" (Fase 10 AT-DE-01) — HTTP stays 200 either way. */
  status?: string;
  degraded_reasons?: string[];
  degraded_detail?: Record<string, unknown>;
}

/** Coarse health state for status dots: green / amber / red / probing. */
export type CpHealth = "ok" | "degraded" | "down" | "probing";

export function useControlPlaneHealth(): UseQueryResult<HealthResp, Error> {
  return useQuery<HealthResp, Error>({
    queryKey: qk.health,
    queryFn: async () => {
      const r = await api<HealthResp>("/api/health");
      if (!r.ok || !r.data) throw new Error(r.error || "unreachable");
      return r.data;
    },
    refetchInterval: 5_000,
    retry: false,
    staleTime: 4_000,
  });
}

/** Derive the coarse CpHealth state from a health query result. */
export function healthState(q: UseQueryResult<HealthResp, Error>): CpHealth {
  if (q.isError) return "down";
  if (q.isSuccess && q.data?.ok) {
    return q.data.status === "degraded" ? "degraded" : "ok";
  }
  return "probing";
}

/** Tailwind classes for a StatusDot per CpHealth. */
export const HEALTH_DOT: Record<CpHealth, string> = {
  ok: "bg-emerald-300 shadow-[0_0_8px_0] shadow-emerald-300/60",
  degraded: "bg-amber-300 shadow-[0_0_8px_0] shadow-amber-300/60",
  down: "bg-rose-300 shadow-[0_0_8px_0] shadow-rose-300/50",
  probing: "bg-zinc-400 animate-pulse",
};

/** Short human label per CpHealth. */
export const HEALTH_LABEL: Record<CpHealth, string> = {
  ok: "healthy",
  degraded: "degraded",
  down: "down",
  probing: "probing",
};
