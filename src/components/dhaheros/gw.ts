/**
 * DhaherOS UI — gateway-first fetch helper (DA-10).
 *
 * Routing contract for the NEW pages mounted by DA-10:
 *  - READS (GET/HEAD) try the token gateway :3032 first
 *    (`?XTransformPort=3032`). If the gateway answers 401 (its
 *    `x-dhos-gateway-token` is not yet attached server-side by the proxy —
 *    a parallel agent owns that change), the helper transparently falls back
 *    to the direct control plane :3031 so the page still renders real data.
 *  - WRITES (POST/DELETE/…) go straight to :3031 — the proven, always-authed
 *    path used by the rest of the shell (`api()` in ./lib.ts).
 *
 * The result reports which route actually served the call (`via`) so the UI
 * can show it honestly. No data is ever fabricated; failures surface as
 * errors exactly like `api()`.
 */
import type { ApiResult } from "./lib";

export type GatewayRoute = 3031 | 3032;

export type GwResult<T> = ApiResult<T> & { via: GatewayRoute };

async function apiPort<T>(
  path: string,
  port: GatewayRoute,
  opts: RequestInit = {},
): Promise<ApiResult<T>> {
  try {
    const sep = path.includes("?") ? "&" : "?";
    const url = `${path}${sep}XTransformPort=${port}`;
    const headers: Record<string, string> = {
      Accept: "application/json",
      ...(opts.headers as Record<string, string> | undefined),
    };
    if (opts.body && !headers["Content-Type"] && typeof opts.body === "string") {
      headers["Content-Type"] = "application/json";
    }
    const res = await fetch(url, { ...opts, headers, cache: "no-store" });
    const text = await res.text();
    let parsed: unknown = null;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      parsed = { raw: text };
    }
    if (!res.ok) {
      const p = parsed as { error?: unknown; message?: unknown } | null;
      const msg =
        (p && (typeof p.error === "string" ? p.error : undefined)) ||
        (p && (typeof p.message === "string" ? p.message : undefined)) ||
        `${res.status} ${res.statusText}`;
      return { ok: false, status: res.status, data: null, error: String(msg) };
    }
    return { ok: true, status: res.status, data: parsed as T, error: null };
  } catch (e) {
    return {
      ok: false,
      status: 0,
      data: null,
      error: e instanceof Error ? e.message : "network_error",
    };
  }
}

/**
 * Gateway-first fetch. GET/HEAD → :3032, fall back to :3031 on 401.
 * Everything else → :3031 directly.
 */
export async function gwApi<T = unknown>(
  path: string,
  opts: RequestInit = {},
): Promise<GwResult<T>> {
  const method = (opts.method ?? "GET").toUpperCase();
  if (method !== "GET" && method !== "HEAD") {
    const r = await apiPort<T>(path, 3031, opts);
    return { ...r, via: 3031 };
  }
  const viaGateway = await apiPort<T>(path, 3032, opts);
  if (viaGateway.status === 401) {
    // gateway token not provisioned/attached yet — honest fallback to the
    // direct control plane (same upstream, same data).
    const direct = await apiPort<T>(path, 3031, opts);
    return { ...direct, via: 3031 };
  }
  return { ...viaGateway, via: 3032 };
}
