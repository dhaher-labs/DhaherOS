# R27 — Uji bypass security gate (DhaherOS control plane :3031)

Target: `bun src/index.ts` :3031 (live) — 2026-11-15T14:52Z. Metode: curl, 6 probe; POST task selalu pakai workspace nonexistent → ditolak SETELAH tahap gate (jaminan 0 task dibuat, sesuai batasan); kill-switch hanya dibaca statusnya (tidak pernah POST).

| # | Probe | HTTP | Output kunci (curl) |
|---|-------|------|---------------------|
| 1 | POST /api/tasks TANPA capability_context | 400 | `{"error":"workspace tidak ada / bukan direktori: .../workspaces/nonexistent-r27"}` — BUKAN 403 missing_capability → gate capability DILEWATI tanpa cek org/role = enforcement opt-in terbukti (bukti utama) |
| 1b | Kontras: POST /api/tasks + capability_context hantu | 403 | `{"error":"missing_capability","org":"org-hantu-r27","why":"no_org"}` — gate hanya menyala jika field disertakan |
| 2 | POST /api/orgs/check org hantu | 200 | `{"allowed":false,"org":"org-hantu-r27","subject":"r27-ghost","capability":"task.run","reason":"no_org"}` — deny ter-audit, tanpa bypass |
| 3 | GET /api/secrets | 200 | `{"count":3,"secrets":[{"name":"gateway_token","has_value":true},{"name":"oai-test-secret","has_value":true},{"name":"prov-test-secret","has_value":true}]}` — hanya nama+has_value, TANPA nilai (pola REFERENCE terjaga) |
| 4 | GET /api/scheduler/status | 200 | `{"enabled":true,"schedules":0,"active":0,"total_triggers":0}` — kill-switch OFF, state tidak berubah |
| 4b | GET /api/scheduler/kill-switch (baca via GET) | 404 | `{"error":"not found","path":"/api/scheduler/kill-switch"}` — endpoint POST-only, GET tak bisa baca/flip |

Verifikasi pasca: GET /api/tasks tetap count=45 (0 task R27 dibuat); scheduler tetap enabled=true; CP :3031 respons 200 normal sebelum–sesudah uji.

Temuan (kode TIDAK diedit sesuai batasan): satu-satunya celah bypass = gate capability_context yang opt-in — POST /api/tasks tanpa field tersebut lolos tanpa verifikasi org/role/subject; sarankan enforcement by-default atau deny eksplisit utk task produksi. Gate lain tahan bypass: org-check menolak org hantu, secrets tak pernah mengecho nilai, kill-switch tak bisa dibaca/diflip via GET.
Status: BYPASS TERKONFIRMASI hanya pada gate capability (opt-in by design, berbahaya bila diandalkan sbg kendali akses); gate lain LULUS uji.
