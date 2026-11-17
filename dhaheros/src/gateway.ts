// DhaherOS Fase 9 slice-1 — API GATEWAY zero-egress (:3032 → control plane :3031).
//
// Keamanan (pola tetap DhaherOS):
//   - Bind 127.0.0.1 ONLY (zero-egress; tak ada antarmuka eksternal).
//   - Upstream WAJIB http://127.0.0.1(:port)/localhost — selain itu gateway menolak start.
//   - Token (DA-15 normalisasi): NILAI kini di FILE state/gateway_token (0600, auto-generate
//     32-byte hex bila hilang; di-SEED dari tabel secrets legacy bila ref sudah diprovision).
//     Env override DHOS_GATEWAY_TOKEN menambahkan token valid kedua (dua token = bucket
//     terpisah). Fallback legacy: tabel secrets via --token-ref tetap diterima.
//     Header auth: x-dhos-gateway-token. Tanpa/salah token → 401 + event gateway_denied.
//     Token belum ada di mana pun → semua request 401 (deny-by-default, jujur ter-audit).
//   - Rate-limit (DA-15 fairness) PER-TOKEN utk request authed (bucket keyed hash token —
//     dua token berbeda TIDAK berbagi bucket), per-IP utk unauth: token bucket (default 60
//     req/mnt, burst 60) → melebihi → 429 {"error":"rate_limited"} + Retry-After + event
//     gateway_rate_limited (dibalas gateway, upstream tak disentuh).
//   - Body cap (DA-15): default 1MB, env DHOS_GATEWAY_MAX_BODY_BYTES → 413
//     {"error":"body_too_large"} + event gateway_body_too_large (upstream tak disentuh).
//   - Trusted proxy (DA-15 item 8): forward ke :3031 MENYISIPKAN api_token control plane
//     server-side (dari state/api_token / env DHOS_API_TOKEN) di header Authorization —
//     header auth client dibuang dulu; UI/gateway-client tak perlu tahu token internal.
//   - Routing: SEMUA /api/* → upstream (fetch forward, stream response). Path lain → 404 +
//     gateway_denied (deny ter-audit).
//   - Audit event ditulis ke tabel events yang sama (append-only) dgn payload via:"gateway".
//
// CLI (durasi via arg untuk uji):
//   bun src/gateway.ts [--port 3032] [--target http://127.0.0.1:3031] [--upstream ... alias]
//       [--token-ref gateway_token] [--rate-per-min 60] [--burst 60] [--duration SEC]
//   Env override: DHOS_GATEWAY_RATE_PER_MIN (default 60), DHOS_GATEWAY_BURST (default 60),
//   DHOS_GATEWAY_TOKEN (token valid tambahan), DHOS_GATEWAY_MAX_BODY_BYTES (cap body),
//   DHOS_API_TOKEN (api_token utk injeksi forward; default baca state/api_token).
import { Database } from "bun:sqlite";
import { existsSync } from "node:fs";
import process from "node:process";
import { timingSafeEqual } from "node:crypto";
import { ROOT, DATA_DIR } from "./paths";
import {
  // DA-04/DA-15: token file contract + rate limiter + body cap (dipakai bersama control plane)
  ensureGatewayTokenFile,
  readTokenFile,
  readApiToken,
  GATEWAY_TOKEN_FILE,
  API_TOKEN_FILE,
  tokenFingerprint,
  maskToken,
  RateLimiter,
  MAX_BODY_BYTES,
} from "./auth";

interface GwArgs {
  port: number;
  upstream: string;
  tokenRef: string;
  ratePerMin: number;
  burst: number;
  durationSec: number | null; // null = jalan terus
}

function parseArgs(argv: string[]): GwArgs {
  const envRate = Number(process.env.DHOS_GATEWAY_RATE_PER_MIN);
  const envBurst = Number(process.env.DHOS_GATEWAY_BURST);
  const a: GwArgs = {
    port: 3032,
    upstream: "http://127.0.0.1:3031",
    tokenRef: "gateway_token",
    ratePerMin: Number.isFinite(envRate) && envRate > 0 ? envRate : 60,
    burst: Number.isFinite(envBurst) && envBurst > 0 ? envBurst : 60,
    durationSec: null,
  };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    const next = () => argv[++i] ?? "";
    if (k === "--port") a.port = Number(next()) || 3032;
    else if (k === "--target" || k === "--upstream") a.upstream = next();
    else if (k === "--token-ref") a.tokenRef = next();
    else if (k === "--rate-per-min") a.ratePerMin = Number(next()) || a.ratePerMin;
    else if (k === "--burst") a.burst = Number(next()) || a.burst;
    else if (k === "--duration") a.durationSec = Number(next()) || null;
  }
  return a;
}

const args = parseArgs(process.argv.slice(2));

// Zero-egress guard: upstream hanya loopback — selain itu TIDAK start (deny-by-default).
function loopbackHttp(u: string): URL | null {
  try {
    const url = new URL(u);
    if (url.protocol === "http:" && (url.hostname === "127.0.0.1" || url.hostname === "localhost")) {
      return url;
    }
  } catch {
    /* fallthrough */
  }
  return null;
}

const upstreamURL = loopbackHttp(args.upstream);
if (!upstreamURL) {
  console.error(`[gateway] upstream harus http://127.0.0.1(:port)/localhost (zero-egress): ${args.upstream} — TIDAK start`);
  process.exit(1);
}

// Akses langsung SQLite yang sama dgn control plane (WAL, multi-proses aman):
// baca nilai token dari tabel secrets (REFERENCE) + append event audit gateway.
const dbPath = `${DATA_DIR}/dhaheros.db`;
let sq: Database | null = null;
if (existsSync(dbPath)) {
  try {
    sq = new Database(dbPath);
    sq.exec("PRAGMA journal_mode = WAL;");
    sq.exec("PRAGMA busy_timeout = 5000;");
  } catch (e) {
    console.error(`[gateway] db gagal dibuka (${String(e)}) → semua request akan 401 (deny-by-default)`);
    sq = null;
  }
} else {
  console.error("[gateway] db tidak ada → semua request 401 (deny-by-default) sampai control plane membuat db");
}

function readToken(ref: string): string | null {
  if (!sq) return null;
  try {
    const r = sq.query("SELECT value FROM secrets WHERE name = ?").get(ref) as
      | { value: string }
      | null;
    return r?.value ?? null;
  } catch {
    return null;
  }
}

// Append-only audit ke tabel events yang sama (task_id NULL; payload via:"gateway").
// NILAI TOKEN TIDAK PERNAH masuk payload/log (pola secret REFERENCE).
function audit(type: string, payload: Record<string, unknown>): void {
  if (!sq) return;
  try {
    sq
      .query("INSERT INTO events (ts, task_id, type, payload) VALUES (?, NULL, ?, ?)")
      .run(new Date().toISOString(), type, JSON.stringify(payload));
  } catch (e) {
    console.error(`[gateway] audit gagal (${type}): ${String(e).slice(0, 120)}`);
  }
}

// ---- DA-15: body cap gateway (default 1MB; env DHOS_GATEWAY_MAX_BODY_BYTES) ----
const GW_MAX_BODY_BYTES = (() => {
  const n = Number(process.env.DHOS_GATEWAY_MAX_BODY_BYTES);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : MAX_BODY_BYTES;
})();

// ---- DA-15: token file contract (normalisasi state/gateway_token, 0600) ----
// Bila file belum ada: seed dari tabel secrets legacy (token-ref) supaya provisioning lama
// tetap sah; tanpa seed → generate 32-byte hex. File selalu 0600. Nilai tidak pernah di-log.
ensureGatewayTokenFile(readToken(args.tokenRef));

// Kumpulan token VALID: env DHOS_GATEWAY_TOKEN (override tambahan) + file state/gateway_token
// + legacy tabel secrets (token-ref). Per-request dibaca ulang (rotasi file diterima).
function validTokens(): string[] {
  const out: string[] = [];
  const envT = process.env.DHOS_GATEWAY_TOKEN?.trim();
  if (envT) out.push(envT);
  const fileT = readTokenFile(GATEWAY_TOKEN_FILE);
  if (fileT) out.push(fileT);
  const legacy = readToken(args.tokenRef);
  if (legacy) out.push(legacy);
  return out;
}

function matchesAny(provided: string, expected: string[]): boolean {
  for (const e of expected) {
    if (tokenMatches(provided, e)) return true;
  }
  return false;
}

// ---- rate limit: token bucket PER-TOKEN (authed) / per-IP (unauth) — DA-15 fairness ----
const limiter = new RateLimiter(args.burst, args.ratePerMin);

function tokenMatches(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) {
    timingSafeEqual(a, a); // tetap konsumsi waktu sebanding
    return false;
  }
  return timingSafeEqual(a, b);
}

function json(data: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: { "content-type": "application/json", ...(extraHeaders ?? {}) },
  });
}

const server = Bun.serve({
  port: args.port,
  hostname: "127.0.0.1", // bind 127.0.0.1 ONLY (zero-egress)
  async fetch(req) {
    const url = new URL(req.url);
    const method = req.method;
    const ip = server.requestIP(req)?.address ?? "127.0.0.1";

    // liveness gateway sendiri (tanpa token; tidak menyentuh upstream)
    if (url.pathname === "/gateway/health" && method === "GET") {
      return json({ ok: true, service: "dhaheros-gateway", port: args.port, upstream: upstreamURL!.origin, ts: new Date().toISOString() });
    }

    // hanya /api/* yang di-route — path lain ditolak ter-audit (deny-by-default)
    if (!url.pathname.startsWith("/api/")) {
      audit("gateway_denied", { via: "gateway", reason: "path_not_allowed", path: url.pathname, method, ip });
      return json({ error: "gateway: hanya /api/* yang di-route" }, 404);
    }

    // rate limit (DA-15 fairness) + auth:
    //   1) validasi token dulu (murah) — authed → bucket PER-TOKEN (hash), unauth → per-IP
    //   2) melebihi bucket → 429 {"error":"rate_limited"} + Retry-After (upstream tak disentuh)
    //   3) tanpa/salah token → 401 + gateway_denied (upstream tak disentuh)
    const provided = req.headers.get("x-dhos-gateway-token") ?? "";
    const expected = validTokens();
    const authed = !!provided && expected.length > 0 && matchesAny(provided, expected);
    const bucketKey = authed ? `tok:${tokenFingerprint(provided)}` : `ip:${ip}`;
    const rl = limiter.allow(bucketKey);
    if (!rl.ok) {
      audit("gateway_rate_limited", {
        via: "gateway",
        reason: "rate_limit_exceeded",
        bucket: authed ? "per-token" : "per-ip",
        ip,
        method,
        path: url.pathname,
        rate_per_min: args.ratePerMin,
        burst: args.burst,
      });
      return json({ error: "rate_limited" }, 429, { "retry-after": String(rl.retryAfterSec) });
    }
    if (!authed) {
      audit("gateway_denied", {
        via: "gateway",
        reason: expected.length === 0 ? "token_not_provisioned" : "invalid_token",
        ip,
        method,
        path: url.pathname,
        token_ref: args.tokenRef,
      });
      return json({ error: "unauthorized (gateway)" }, 401);
    }

    // body cap (DA-15): content-length terlihat → tolak cepat; selain itu buffer dan ukur
    // aktual (gateway memang mem-buffer body utk forward) → 413 (upstream tak disentuh).
    let fwdBody: ArrayBuffer | undefined = undefined;
    if (method !== "GET" && method !== "HEAD") {
      const cl = Number(req.headers.get("content-length") ?? "0");
      if (Number.isFinite(cl) && cl > GW_MAX_BODY_BYTES) {
        audit("gateway_body_too_large", {
          via: "gateway",
          reason: "body_cap_exceeded",
          cap_bytes: GW_MAX_BODY_BYTES,
          content_length: cl,
          ip,
          method,
          path: url.pathname,
        });
        return json({ error: "body_too_large" }, 413);
      }
      fwdBody = await req.arrayBuffer();
      if (fwdBody.byteLength > GW_MAX_BODY_BYTES) {
        audit("gateway_body_too_large", {
          via: "gateway",
          reason: "body_cap_exceeded",
          cap_bytes: GW_MAX_BODY_BYTES,
          body_bytes: fwdBody.byteLength,
          ip,
          method,
          path: url.pathname,
        });
        return json({ error: "body_too_large" }, 413);
      }
    }

    // forward ke upstream — header host + SEMUA header auth client dibuang; gateway sbg
    // TRUSTED PROXY menyisipkan api_token control plane server-side (DA-15 item 8) supaya
    // forward lolos AuthN :3031 tanpa client perlu tahu token internal. Body diteruskan;
    // response di-stream, header hop-by-hop dibuang.
    const fwdHeaders = new Headers(req.headers);
    fwdHeaders.delete("host");
    fwdHeaders.delete("x-dhos-gateway-token");
    fwdHeaders.delete("x-dhos-token");
    fwdHeaders.delete("authorization");
    fwdHeaders.delete("content-length");
    fwdHeaders.delete("connection");
    const apiToken = process.env.DHOS_API_TOKEN?.trim() || readApiToken();
    if (apiToken) fwdHeaders.set("authorization", `Bearer ${apiToken}`);
    try {
      const upstream = await fetch(`${upstreamURL.origin}${url.pathname}${url.search}`, {
        method,
        headers: fwdHeaders,
        body: fwdBody,
        redirect: "manual",
      });
      const outHeaders = new Headers();
      upstream.headers.forEach((v, k) => {
        const lk = k.toLowerCase();
        if (lk !== "content-length" && lk !== "content-encoding" && lk !== "transfer-encoding") {
          outHeaders.set(k, v);
        }
      });
      return new Response(upstream.body, { status: upstream.status, headers: outHeaders });
    } catch (e) {
      audit("gateway_upstream_error", {
        via: "gateway",
        reason: "upstream_unreachable",
        ip,
        method,
        path: url.pathname,
        detail: String(e).slice(0, 200),
      });
      return json({ error: "upstream unreachable (gateway)" }, 502);
    }
  },
});

console.log(
  `[gateway] listening 127.0.0.1:${args.port} → upstream ${upstreamURL.origin} | token sources: file state/gateway_token${process.env.DHOS_GATEWAY_TOKEN ? " + env override" : ""}${readToken(args.tokenRef) ? " + legacy secrets-ref" : ""} (nilai tidak di-log: ${maskToken(readTokenFile(GATEWAY_TOKEN_FILE) ?? "")}) | rate=${args.ratePerMin}/mnt burst=${args.burst} (bucket per-token/per-IP) | body cap=${GW_MAX_BODY_BYTES}B | api_token inject: ${readApiToken() ? "yes" : "NO (forward akan 401 sampai control plane boot)"} | pid=${process.pid}`
);

if (args.durationSec !== null) {
  setTimeout(() => {
    console.log(`[gateway] durasi ${args.durationSec}s habis — exit`);
    server.stop(true);
    process.exit(0);
  }, args.durationSec * 1000);
}
