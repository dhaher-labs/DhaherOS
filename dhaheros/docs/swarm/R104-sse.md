# R104 — SSE task-progress (task 60w21-c) — RANCANGAN SAJA, tanpa implementasi

## Kondisi kini (temuan R89 pola 3: polling → streaming)
- `events-tab.tsx`: 2 useQuery (`/api/events?limit=100` + `/api/events/summary`) refetch tiap 5s; UI path: client → Next :3000 catch-all `/api/[...path]` → Caddy :81 → control plane :3031.
- Backend: Bun :3031 `GET /api/events` (listEvents, cap 2000); event ditulis `insertEvent` (db.ts:148) ke SQLite WAL (busy_timeout 5000, R103). Gateway audit :3032 (gateway.ts:118) insert DB via proses lain → tail harus lintas-proses.

## Desain
1. **Server** `GET /api/stream/events` di :3031 (Bun): response SSE `text/event-stream`, `cache-control: no-cache, no-transform`, `x-accel-buffering: no`. Format: backfill awal 100 event terakhir (satu event SSE per baris `id:<rowid>` `data:<json>`), lalu **tail loop setInterval 1s** query `SELECT ... WHERE rowid > :last ORDER BY rowid` (read-only, aman lintas-proses WAL — ini sengaja, bukan in-proc EventEmitter, karena gateway :3032 menulis dari proses lain). Heartbeat `: ping` tiap 15s (Bun.serve idleTimeout default 30s). Putus koneksi via `req.signal`/AbortSignal; `Last-Event-ID` header → resume dari rowid tsb.
2. **Next route baru** `src/app/api/stream/events/route.ts`: passthrough `new Response(upstream.body)` TANPA `await res.text()` — WAJIB, karena catch-all `/api/[...path]/route.ts` membuffer (`await upstreamRes.text()`, line ~76) → SSE mati kalau lewat sana. Static route menang atas catch-all. `runtime=nodejs`, `dynamic=force-dynamic`, forward XTransformPort=3031.
3. **Client hook** `useEventStream` (src/components/dhaheros): `EventSource("/api/stream/events?XTransformPort=3031")` (auto-reconnect + Last-Event-ID gratis); buffer rolling 100 event di state; events-tab ganti useQuery events dengan hook ini (summary tetap polling 5s, murah). Fallback: onError 3× berturut → turun ke polling lama.

## Risiko
- **Caddy buffering**: Caddyfile tak set `flush_interval`; Caddy auto-detect `text/event-stream` (flush -1) di v2 modern, tapi butuh verifikasi `curl -N`. Mitigasi: tambah eksplisit `flush_interval -1` di blok reverse_proxy XTransformPort (1 baris config).
- **Chain timeout/idle**: heartbeat 15s < idleTimeout Bun 30s; Next fetch upstream tanpa timeout — aman untuk streaming, tapi dev-mode HMR bisa mematikan koneksi → hook reconnect menangani.
- **Koneksi long-lived**: tiap tab = 1 socket persisten; cap client (mis. max 10 / IP di handler, 429 jika lebih) + event only kecil (payload JSON ≤ few KB).
- **SQLite read concurrency**: query tail 1s read-only di WAL, dilindungi busy_timeout R103 — risiko rendah; hindari `BEGIN` eksplisit.
- **Gateway :3032**: SSE melewatinya hanya jika UI dialihkan ke sana — saat ini UI via Caddy :81, jadi tidak terdampak; rate-limit token bucket hitung per-request koneksi, bukan per-event.

## Effort (rancangan+verify, bukan termasuk implementasi)
- Server SSE :3031 (~80 LOC incl. tail/heartbeat/resume): 0.5 hari. Next passthrough route (~40 LOC): 0.25 hari.
- Hook + refactor events-tab (~120 LOC): 0.5 hari. AT-SSE tests (backfill/heartbeat/reconnect/fallback) + EVIDENCE: 0.5 hari.
- **Total ≈ 1.5–2 hari** per sit. Kontrak polling lama dipertahankan → rollback trivial (hapus route + hook kembali ke useQuery).
