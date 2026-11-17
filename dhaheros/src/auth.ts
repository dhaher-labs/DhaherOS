// DhaherOS — DA-04 (Deep Audit v1): AuthN + rate limit + body cap untuk control plane :3031.
//
// Kontrak token file (STRICT):
//   - state/api_token WAJIB ada saat boot (32-byte hex = 64 chars, chmod 600, auto-generate
//     bila tidak ada). Auth via header `Authorization: Bearer <t>` ATAU `x-dhos-token: <t>`.
//   - GET /api/health TETAP TERBUKA (supervisor daemon + liveness bergantung padanya).
//   - Semua endpoint /api/* lain tanpa/salah token → 401 {"error":"unauthorized"}.
//   - Denial di-audit sebagai event type `auth_denied` TAPI rate-limited (maks 5 event/menit)
//     supaya flood tidak men-spam tabel events.
//   - Rate limit per-token (authed) / per-IP (unauth) → 429 {"error":"rate_limited"} + Retry-After.
//   - Body cap (default 1MB, env DHOS_MAX_BODY_BYTES) → 413 {"error":"body_too_large"}.
//
// NILAI TOKEN TIDAK PERNAH di-log/event/response — hanya versi tersamarkan (maskToken:
// 4 karakter pertama + panjang). Semua pembandingan token memakai timingSafeEqual.
import { existsSync, mkdirSync, chmodSync, writeFileSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { timingSafeEqual, createHash, randomBytes } from "node:crypto";
import { STATE_DIR } from "./paths";

export const API_TOKEN_FILE = path.join(STATE_DIR, "api_token");
export const GATEWAY_TOKEN_FILE = path.join(STATE_DIR, "gateway_token");

// Body cap :3031 (DA-04). Default 1MB; override env DHOS_MAX_BODY_BYTES (byte, >0).
export const MAX_BODY_BYTES = (() => {
  const n = Number(process.env.DHOS_MAX_BODY_BYTES);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 1048576;
})();

// Rate limit :3031 (DA-04). Default 120 req/menit (burst = rate); env DHOS_RATE_PER_MIN.
export const RATE_PER_MIN = (() => {
  const n = Number(process.env.DHOS_RATE_PER_MIN);
  return Number.isFinite(n) && n > 0 ? n : 120;
})();

// Event audit auth_denied dibatasi 5/menit (DA-04) — flood tidak men-spam events.
export const AUTH_DENY_EVENT_MAX_PER_MIN = 5;

// ---- token file contract ----
function ensureTokenFile(file: string, seed?: string | null): void {
  mkdirSync(STATE_DIR, { recursive: true });
  if (!existsSync(file)) {
    const seedVal = seed && seed.length >= 16 && seed.length <= 128 && !/[\s\r\n]/.test(seed) ? seed : null;
    const val = seedVal ?? randomBytes(32).toString("hex");
    writeFileSync(file, val + "\n", { mode: 0o600 });
  }
  try {
    // tegakkan 0600 walau file sudah ada (perm bisa berubah di luar kontrol kita)
    const st = statSync(file);
    if ((st.mode & 0o777) !== 0o600) chmodSync(file, 0o600);
  } catch {
    /* file hilang antara cek → dibuat ulang saat boot berikutnya */
  }
}

/** DA-04: pastikan state/api_token ada (0600, auto-generate 32-byte hex bila hilang). */
export function ensureApiTokenFile(): void {
  ensureTokenFile(API_TOKEN_FILE);
}

/**
 * DA-15: pastikan state/gateway_token ada (0600). Bila file belum ada dan seed diberikan
 * (nilai legacy dari tabel secrets — provisioning lama), seed dipakai supaya token lama
 * tetap sah; tanpa seed → generate 32-byte hex. Nilai TIDAK dikembalikan/di-log.
 */
export function ensureGatewayTokenFile(seed?: string | null): void {
  ensureTokenFile(GATEWAY_TOKEN_FILE, seed);
}

export function readTokenFile(file: string): string | null {
  try {
    const raw = readFileSync(file, "utf8").trim();
    return raw.length > 0 ? raw : null;
  } catch {
    return null;
  }
}

export function readApiToken(): string | null {
  return readTokenFile(API_TOKEN_FILE);
}

/** DA-04: ekstraksi token request — `Authorization: Bearer <t>` ATAU `x-dhos-token: <t>`. */
export function extractRequestToken(req: Request): string | null {
  const auth = req.headers.get("authorization") ?? "";
  if (auth.startsWith("Bearer ")) {
    const t = auth.slice(7).trim();
    if (t) return t;
  }
  const x = req.headers.get("x-dhos-token") ?? "";
  const xt = x.trim();
  if (xt) return xt;
  return null;
}

/** Pembandingan konstan-waktu (aman length-mismatch, pola gateway.ts). */
export function tokenMatches(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) {
    timingSafeEqual(a, a); // tetap konsumsi waktu sebanding
    return false;
  }
  return timingSafeEqual(a, b);
}

/** Fingerprint bucket rate-limit — hash, BUKAN nilai token (tidak pernah di-log). */
export function tokenFingerprint(t: string): string {
  return createHash("sha256").update(t).digest("hex").slice(0, 16);
}

/** Versi tersamarkan utk log/evidence — 4 karakter pertama + panjang. TANPA nilai penuh. */
export function maskToken(t: string): string {
  return `${t.slice(0, 4)}****len=${t.length}`;
}

// ---- token bucket (per-key: per-token / per-IP) ----
export interface RateDecision {
  ok: boolean;
  retryAfterSec: number;
}

export class RateLimiter {
  private buckets = new Map<string, { tokens: number; last: number }>();
  constructor(private burst: number, private perMin: number) {}

  allow(key: string): RateDecision {
    const nowMs = Date.now();
    const refillPerMs = this.perMin / 60000;
    const b = this.buckets.get(key) ?? { tokens: this.burst, last: nowMs };
    b.tokens = Math.min(this.burst, b.tokens + (nowMs - b.last) * refillPerMs);
    b.last = nowMs;
    if (b.tokens >= 1) {
      b.tokens -= 1;
      this.buckets.set(key, b);
      return { ok: true, retryAfterSec: 0 };
    }
    this.buckets.set(key, b);
    const waitMs = (1 - b.tokens) / refillPerMs;
    return { ok: false, retryAfterSec: Math.max(1, Math.ceil(waitMs / 1000)) };
  }
}

/** Gerbang kuota event auth_denied — true = boleh tulis event (maks 5/menit, window menit fixed). */
export function makeAuthDenyGate(): () => boolean {
  let windowStart = 0;
  let count = 0;
  return () => {
    const w = Math.floor(Date.now() / 60000);
    if (w !== windowStart) {
      windowStart = w;
      count = 0;
    }
    count += 1;
    return count <= AUTH_DENY_EVENT_MAX_PER_MIN;
  };
}
