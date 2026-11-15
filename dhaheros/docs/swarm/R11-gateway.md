# R11 — Gateway Zero-Egress Audit (task 60w3-a)
2026-11-15 · Scope: src/gateway.ts (live :3032, pid bun 2598) + kontrol :3031. Read-only; kode tidak diubah; service tidak direstart.

## Hasil uji curl (:3032)
- GET /api/secrets tanpa token → `{"error":"unauthorized (gateway)"}` HTTP 401
- GET /api/tasks tanpa token → `{"error":"unauthorized (gateway)"}` HTTP 401
- POST /api/tasks tanpa token → `{"error":"unauthorized (gateway)"}` HTTP 401
- GET /gateway/health tanpa token → HTTP 200 (by design: liveness, tidak menyentuh upstream)
- Rate-limit bucket (70 req cepat, default 60/mnt burst 60): 60×401 + 10×429 → token bucket
  per-IP bekerja sesuai desain; 429 dibalas gateway sebelum auth, upstream tak disentuh.

## Mekanisme token REFERENCE + audit
- Nilai token dibaca server-side dari tabel secrets (gateway.ts readToken L100–110, ref default
  "gateway_token"); header x-dhos-gateway-token; komparasi timingSafeEqual (L143–151).
- gateway_token terprovision (has_value=true); GET /api/secrets :3031 hanya nama+has_value —
  nilai TIDAK pernah di log/event/response. Event audit terbukti append-only: gateway_denied (72),
  gateway_rate_limited (22), payload via:"gateway" tanpa nilai token (cek bun:sqlite readonly).
- Bind :3032 terkonfirmasi 127.0.0.1 ONLY (ss: `127.0.0.1:3032`, hostname:"127.0.0.1" L162).

## Temuan :3031 (R01/R04) — apakah gateway membungkus cukup?
- ss -tlnp: `*:3031` — TIDAK berubah sejak R01/R04 (Bun.serve index.ts:1051 tanpa hostname).
- :3031 TETAP telanjang: GET /api/health langsung tanpa token → 200; GET /api/secrets → 200
  (nama secret terbaca); terjangkau via IP LAN 21.0.16.14:3031 → 200.
- Gateway :3032 BUKAN pembungkus protektif :3031 — ia layer tambahan, bukan proxy wajib; setiap
  proses lokal (bahkan peer LAN) bisa bypass token gateway langsung ke :3031, termasuk
  POST /api/tasks (eksekusi shell), /api/secrets, /api/scheduler/kill-switch tanpa auth.

## Rekomendasi bind
1. WAJIB: index.ts Bun.serve (:3031) → `hostname: "127.0.0.1"` (pola sudah terbukti di
   gateway.ts:162) — menghapus eksposur 0.0.0.0/LAN; proses lokal tetap bisa mengakses.
2. WAJIB: auth token di awal handle() :3031 untuk semua endpoint (reuse tabel secrets, pola
   gateway) — bind saja tidak cukup: proses lokal tetap bisa menembus tanpa token.
3. Jika :3031 memang harus multi-host suatu saat: allowlist sumber di host/firewall, TAPI tetap
   bind 127.0.0.1 + proxy ber-auth adalah desain yang lebih benar.
Bukti: ss -tlnp (2 baris), curl live (401/200/429 di atas), bun:sqlite readonly (events + secrets).
