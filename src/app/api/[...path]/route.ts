/**
 * DhaherOS UI — Next.js catch-all API proxy.
 *
 * WHY: the control plane lives at :3031 behind the Caddy gateway (Caddyfile on
 * :81). When the page is served directly from the Next.js dev server on :3000,
 * relative fetches to `/api/tasks?XTransformPort=3031` would otherwise hit
 * Next.js's own /api routing and 404. This catch-all forwards any unmatched
 * /api/* request (with XTransformPort set) to the named local port, so the
 * relative-path + XTransformPort contract works from any origin.
 *
 * Static /api/* routes (health, chat, control, etc.) take precedence over this
 * catch-all — only unknown /api/* paths get proxied.
 *
 * DA-04 (Deep Audit v1) — AuthN :3031: the control plane now requires a bearer
 * token on every endpoint except GET /api/health. This proxy is the TRUSTED
 * SERVER-SIDE forwarder: it reads the token files directly from disk
 * (dhaheros/state/api_token for :3031, dhaheros/state/gateway_token for :3032)
 * and attaches the correct header when forwarding. Tokens are NEVER exposed to
 * client code and NEVER logged. Client-supplied auth headers are not forwarded.
 */
import { NextRequest, NextResponse } from "next/server";
import { readFileSync } from "node:fs";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Restrict to a safe internal range so this is not an open proxy. */
function allowedPort(port: number): boolean {
  return Number.isInteger(port) && port >= 3000 && port <= 3999;
}

/** Server-side token file read — value stays in this process, never logged. */
function readTokenFile(name: string): string | null {
  try {
    const raw = readFileSync(`/home/z/my-project/dhaheros/state/${name}`, "utf8").trim();
    return raw.length > 0 ? raw : null;
  } catch {
    return null;
  }
}

async function proxy(
  req: NextRequest,
  ctx: { params: Promise<{ path: string[] }> },
): Promise<Response> {
  const { path } = await ctx.params;
  const url = new URL(req.url);
  const portStr = url.searchParams.get("XTransformPort");

  if (!portStr) {
    return NextResponse.json(
      { error: "not_found", path: path.join("/") },
      { status: 404 },
    );
  }

  const port = Number(portStr);
  if (!allowedPort(port)) {
    return NextResponse.json(
      { error: "bad_port", port: portStr },
      { status: 400 },
    );
  }

  // Build upstream URL — preserve the full original query (XTransformPort is
  // ignored by the upstream; harmless).
  const upstreamPath = "/api/" + path.join("/");
  const upstream = new URL(upstreamPath, `http://127.0.0.1:${port}/`);
  upstream.search = url.search;

  const fwdHeaders: Record<string, string> = {
    accept: req.headers.get("accept") || "application/json",
  };
  const ct = req.headers.get("content-type");
  if (ct) fwdHeaders["content-type"] = ct;
  const idem = req.headers.get("x-idempotency-key");
  if (idem) fwdHeaders["x-idempotency-key"] = idem;

  // DA-04/DA-15: attach the INTERNAL token server-side, per target service.
  //   :3031 control plane → Authorization: Bearer <state/api_token>
  //   :3032 dhaheros gateway → x-dhos-gateway-token: <state/gateway_token>
  // (gateway :3032 injects the api_token itself when forwarding to :3031.)
  // Client-supplied auth headers are deliberately NOT forwarded.
  if (port === 3031) {
    const t = readTokenFile("api_token");
    if (t) fwdHeaders["authorization"] = `Bearer ${t}`;
  } else if (port === 3032) {
    const t = readTokenFile("gateway_token");
    if (t) fwdHeaders["x-dhos-gateway-token"] = t;
  }

  const init: RequestInit = {
    method: req.method,
    headers: fwdHeaders,
    cache: "no-store",
  };

  if (req.method !== "GET" && req.method !== "HEAD") {
    init.body = await req.text();
  }

  try {
    const upstreamRes = await fetch(upstream.toString(), init);
    const text = await upstreamRes.text();
    const headers = new Headers();
    const uct = upstreamRes.headers.get("content-type");
    headers.set("content-type", uct || "application/json");
    return new NextResponse(text, {
      status: upstreamRes.status,
      headers,
    });
  } catch (e: any) {
    return NextResponse.json(
      {
        ok: false,
        error: "upstream_unreachable",
        port,
        detail: String(e?.message || e),
      },
      { status: 502 },
    );
  }
}

export {
  proxy as GET,
  proxy as POST,
  proxy as PUT,
  proxy as PATCH,
  proxy as DELETE,
  proxy as HEAD,
  proxy as OPTIONS,
};
