# DhaherOS — ARSITEKTUR (R53, task 60w11-b)

Sumber: `dhaheros/src/*.ts` + laporan swarm R11 (gateway), R14 (providers), R20 (wiring).
Health = curl live saat penulisan (2026-11-15). Path UI relatif ke root workspace `/home/z/my-project`.

## Diagram alur (ASCII)

```
                 [Browser pemilik]
                        |
             http://<host>:81  (Caddy)
                        |
      ,-----------------+------------------,
      | query XTransformPort=N     default |
      v                                   v
 reverse_proxy 127.0.0.1:{N}      Next.js UI :3000
 (Caddyfile :81, transform port)  src/app/page.tsx (shell 7 tab)
      |                                   |
      |        fetch relatif /api/*?XTransformPort=3031 (kontrak lib.ts; dilarang localhost:3031 langsung)
      |                                   v
      |                   catch-all proxy src/app/api/[...path]/route.ts
      |                   (whitelist port 3000-3999, passthrough body/idem-key)
      |                                   |
      +----------------------------> [CONTROL PLANE :3031]  Bun.serve (dhaheros/src/index.ts)
                                                |
              ,------------------+--------------+--------------,
              v                  v                             v
   [executor]                [providers]                  [gateway :3032]
   dhaheros/src/executor.ts  dhaheros/src/providers.ts    dhaheros/src/gateway.ts
   Bun.spawn, artefak,       registry 13 provider,        bind 127.0.0.1 ONLY (zero-egress),
   timeout/budget/cancel     secret REFERENCE             x-dhos-gateway-token (tabel secrets),
              |              gate isLocalHttp             rate-limit 60/mnt, audit events
              v                       |                          |
   [worker protocol]                  |                          v
   dhaheros/src/worker.ts             |              forward /api/* -> CP :3031
   claim/heartbeat/report             |              (UI TIDAK lewat gateway — R11/WIRING)
   CLI --server 127.0.0.1:3031        |
                                      |
        ,-----------------------------+-----------------------------,
        | jalur A: glm-chat (openai-compatible v1)                  | jalur B: zai-local (builtin)
        v                                                           v
 http://127.0.0.1:3000/api/openai/v1/chat/completions    SDK in-process (dhaheros/src/zai_local.ts:70)
   -> BRIDGE GLM Next.js                                   await import("z-ai-web-dev-sdk")
   src/app/api/openai/v1/chat/completions/route.ts         ZAI.create() -> chat.completions.create
   (bearer YAO_BRIDGE_TOKEN; R14 ok:true)                                |
        |                                                                v
        +------------------------->  https://internal-api.z.ai/v1  <-----+
                                     (satu-satunya egress non-loopback, BY DESIGN R40;
                                      kredensial platform via .z-ai-config, tak pernah di-echo)
```

## Tabel komponen

| Komponen | Port | File src | Status sehat (curl live) |
|---|---|---|---|
| Caddy gateway (XTransformPort→port bebas) | 81 | /home/z/my-project/Caddyfile | SEHAT — 200 |
| UI Next.js (shell Dhaher OS, 7 tab) | 3000 | src/app/page.tsx | SEHAT — 200 |
| Catch-all proxy UI→CP | (via 3000) | src/app/api/[...path]/route.ts | SEHAT — 502 hanya bila CP mati (W-99) |
| Bridge GLM (openai-compatible) | (via 3000) | src/app/api/openai/v1/chat/completions/route.ts | SEHAT — R14 ok:true, latency 11.4s (timeout_ms 15000) |
| Control plane (REST API semua domain) | 3031 | dhaheros/src/index.ts | SEHAT — 200 (bind *:3031; R11: belum 127.0.0.1-only) |
| API gateway zero-egress | 3032 | dhaheros/src/gateway.ts | DOWN — 000 (tidak listening saat penulisan; supervisor v5 menjaga auto-heal) |
| Executor (spawn, artefak, budget) | in-proc CP | dhaheros/src/executor.ts | SEHAT — AT-03/04/09/12 PASS |
| Worker protocol (claim/heartbeat/report) | in-proc CP + CLI | dhaheros/src/worker.ts | SEHAT — R12, seat seats.json |
| Provider registry + test | in-proc CP | dhaheros/src/providers.ts | SEHAT — deny egress eksternal 400 endpoint_not_local (R14) |
| ZAI SDK lokal (builtin zai-local) | in-proc CP | dhaheros/src/zai_local.ts | SEHAT — AT-ZAI-01/02 PASS |
| DB SQLite WAL (tasks/events/secrets) | — | dhaheros/src/db.ts → data/dhaheros.db | SEHAT — dibaca bersama gateway (WAL) |

## Catatan arsitektur (R11/R14/R20)

1. **R20 — wiring bersih**: DAG import tanpa circular; gateway/flow/mock_* = entry point mandiri
   via verify_at.sh (bukan dead code); executor memanggil zaiChatComplete langsung (coupling diketahui).
2. **R11 — gateway**: token REFERENCE server-side (nilai tak pernah di-log), timingSafeEqual,
   429 sebelum auth; :3031 telanjang = risiko #1 (rekomendasi bind 127.0.0.1 + auth).
3. **R14 — provider**: glm-chat jalur LLM sah (glm-4.6); glm-local = baris mati (endpoint base
   tanpa /chat/completions → 404), usang; zero-egress registry utuh (hanya 127.0.0.1/builtin).
