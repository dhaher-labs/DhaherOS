# R40 — Audit Egress (task 60w8-d, 2026-11-15) — READ-ONLY

Metode: grep `fetch|Bun.http|WebSocket|Bun.connect|node:net` di src/ + verifikasi SDK `z-ai-web-dev-sdk/dist/index.js` + config chain. Semua handler `fetch()` lain (index.ts:1103, gateway.ts:163, mock_*.ts) = inbound Bun.serve, bukan egress.

| # | Jalur egress | Tujuan | Status policy |
|---|---|---|---|
| 1 | Provider registry `testProvider` fetch (providers.ts:506) | Endpoint terdaftar; gate `isLocalHttp` (providers.ts:191,271) hanya 127.0.0.1/localhost | OK — deny non-lokal 400 `endpoint_not_local` terkonfirmasi R14 + event `provider_denied` |
| 2 | Redirect chain testProvider (providers.ts:514) | Re-fetch ke `location` TANPA re-validasi `isLocalHttp` | GAP — redirect bisa melompat keluar host (credential aman: hop-1 only, AT-30); rekomendasi: re-check loopback per hop |
| 3 | `zaiChatComplete` (zai_local.ts:70-75; executor.ts:13 via runProviderTask, protocol zai-local) | BUKAN bridge lokal :3000 — SDK in-process POST `${baseUrl}/chat/completions`; config chain cwd→~→`/etc/.z-ai-config` = baseUrl `https://internal-api.z.ai/v1` (Bearer apiKey platform, tak pernah di-echo kode) | BY DESIGN — egress HTTPS platform-internal; lolos dari gate isLocalHttp sbg sentinel `builtin://zai-local` (tanpa host jaringan di registry). Bridge :3000 hanya jalur glm-chat (127.0.0.1:3000/api/openai/v1/chat/completions → Next.js → SDK sama, bukti R14 §3) |
| 4 | Gateway forward (gateway.ts:216) | Upstream `loopbackHttp` guard start (gateway.ts:65-80) — http 127.0.0.1/localhost saja, default :3031; redirect `manual` (tidak diikuti) | OK |
| 5 | Worker client poll (worker.ts:537) | `--server` arg; default `http://127.0.0.1:3031` | OPERATOR — tidak ada gate kode utk arg non-lokal (CLI terawasi) |
| 6 | Scheduler trigger (scheduler.ts:173) | Hardcoded `http://127.0.0.1:${PORT}/api/tasks` | OK — self-loopback |
| 7 | Knowledge ingest (knowledge.ts:87-106) | `readFileSync` terbatas `KNOWLEDGE_ROOT` (`isInside`); tidak ada download/fetch | OK — tanpa egress |
| 8 | Bun.spawn task/flow (executor.ts:134, flow.ts:111, worker.ts:574) | Command shell arbitrer di workspace, env bersih (PATH/HOME, AT-09) | SURFACE — bisa memanggil tool jaringan (curl dkk.) jika ditulis eksplisit di command; di luar gate jaringan kode |

Kesimpulan: deny non-lokal registry utuh (R14); satu egress nyata non-loopback = zai-local via SDK platform (internal-api.z.ai, kredensial dikelola platform, tanpa kebocoran secret di kode/artefak). GAP: redirect-hop testProvider tidak direvalidasi + worker `--server` tak ter-gate. Knowledge/scheduler: bersih.
