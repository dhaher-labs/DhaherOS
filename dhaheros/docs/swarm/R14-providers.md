# R14 — Audit Zero-Egress Provider Registry (task 60w3-d, 2026-11-15)

Scope: READ-ONLY `src/providers.ts` + data live (DB via bun:sqlite mode=ro). Tidak ada perubahan kode/skema; satu-satunya tulis = deny-test (POST provider, HARAPAN 400) + test provider. Bukti: `/api/providers` via `XTransformPort=3031`.

## (1) GET /api/providers — 200 OK, count=13
glm-chat (openai-compatible, ep `http://127.0.0.1:3000/api/openai/v1/chat/completions`, glm-4.6, secret✓) · glm-local (openai-compatible, ep `http://127.0.0.1:3000/api/openai/v1`, glm-4.6, secret✓) · p-anth-redirect, p-anthropic (anthropic-messages :4522) · p-echo, p-hpnosec, p-min, p-nosec, p-probe, p-redirect (http-json :4511) · p-oai, p-oai-redirect (openai-compatible :4521) · zai-local (builtin, `builtin://zai-local`). Semua endpoint non-builtin = 127.0.0.1 ✓ (zero-egress konsisten di data live).

## (2) Deny-test egress eksternal — PASS 400
POST `/api/providers?XTransformPort=3031` `{name:deny-egress-r14, protocol:openai-compatible, endpoint:https://api.example.com/v1/chat/completions, ...}` → HTTP 400:
`{"error":"endpoint_not_local","endpoint":"https://api.example.com/v1/chat/completions"}` — gate `isLocalHttp` (providers.ts:191,269) menolak host non-lokal + event `provider_denied` tercatat. Registry tidak bertambah (count tetap 13) ✓.

## (3) glm-chat TERVERIFIKASI ok:true
- Reg 14:20:46Z → test 14:33:01Z: `ok:true, status:200, latency_ms:11416` (timeout_ms=15000) → GLM nyata via bridge Next.js `src/app/api/openai/v1/chat/completions/route.ts` (z-ai-web-dev-sdk, bearer YAO_BRIDGE_TOKEN).
- Catatan: default timeout 5000ms → `fetch_error:TimeoutError` (latensi GLM ~11.4s; riwayat juga ada ok 357ms @14:23). Uji provider GLM harus `timeout_ms:15000` (max kontrak) — rekomendasi catat di UI/ops.
- Riwayat `credential_header_not_received` @14:20:46 = requirement got_auth lama utk responseKind non-echo; sudah dilepas P-run-60 (providers.ts:568-579) ✓.

## (4) glm-local 404 — akar masalah + rekomendasi
- Akar: endpoint `http://127.0.0.1:3000/api/openai/v1` = BASE URL TANPA path `/chat/completions`. Kontrak (providers.ts:20) mewajibkan endpoint penuh; `testProvider` POST persis ke endpoint terdaftar; Next.js hanya punya route `/api/openai/v1/chat/completions` (+ `/models`) → POST base path = 404 (`{"error":"not found","path":"/api/openai/v1"}`). Bukti event: 14:20:28Z & 14:32:37Z `http_status_404` (10-14ms). Tidak pernah ok sejak registrasi.
- Status: baris mati/duplikat glm-chat; grep `glm` di src/ = 0 referensi aktif (hanya komentar) → aman dihapus.
- Rekomendasi cleanup/migration (perlu kode, di luar R14): (a) registry TANPA endpoint DELETE/revoke (index.ts hanya GET/POST) → tambahkan admin `DELETE /api/providers/:name` atau kolom `disabled` + event audit `provider_deleted`; (b) hapus glm-local setelah konsumen (executor/UI) menunjuk glm-chat; (c) validasi createProvider: utk protocol openai-compatible, warn/deny endpoint yang tidak diakhiri path capability (mis. `/chat/completions`) bila model_id+capabilities menuntutnya.

## Kesimpulan
Zero-egress utuh: deny eksternal PASS (400 endpoint_not_local), hanya 127.0.0.1/builtin di registry, secret by-reference, sentinel zai-local tetap tertutup. glm-chat = jalur LLM lokal sah (ok:true); glm-local = data usang utk di-migrasi → glm-chat lalu di-prune via endpoint delete baru.
