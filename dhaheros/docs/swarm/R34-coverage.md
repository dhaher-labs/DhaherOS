# R34 — Peta Celah Cakupan AT (DhaherOS)

**Tanggal:** 2026-11-13 (R34, audit statis) · **Sumber:** docs/AT_MAP.md, src/index.ts (±52 rute), verify_at.sh (~100 AT)
**Metode:** tiap endpoint src/index.ts + fitur kunci (hang, scheduler, entities, workflows, policy bindings, provider real glm-chat) dicocokkan ke blok uji verify_at.sh — tanpa eksekusi, tanpa ubah kode.

| Fitur / endpoint | Ada AT formal? | Prioritas tindakan |
|---|---|---|
| Provider **real glm-chat** (bridge GLM) | ❌ Tidak ada AT & belum terimplement — hanya komentar providers.ts:571; jalur LLM lokal kini lewat builtin zai-local (AT-ZAI-01/02) | **TINGGI** — owner-gated: butuh keputusan bridge; bila direalisasikan susun AT kontrak (parity AT-45..47 + zero-egress) |
| GET /api/providers + GET /api/providers/:id | ❌ Tanpa AT — verify hanya POST create + POST :id/test (AT-45/46/47, AT-PR-01..06, AT-ZAI) | SEDANG |
| GET /api/workflows + GET /api/workflows/:id | ❌ Tanpa AT — AT-44 hanya POST template/run (GET hanya narasi run-7) | SEDANG |
| GET /api/policy/bindings | ❌ Tanpa AT — AT-44 hanya POST binding | SEDANG |
| GET /api/orgs + GET /api/orgs/:id | ❌ Tanpa AT — AT-42/43 hanya POST org + /check (GET hanya narasi run-6) | RENDAH–SEDANG |
| Hang suspend/resume | ✅ AT-HG-01..04 (verify run-59) — tapi **belum tercantum di AT_MAP.md** | SEDANG (sinkron peta, bukan celah uji) |
| Scheduler | ✅ AT-SC-01..07 + AT-UI-SCH-01 (create/trigger/dedup/kill-switch/status/enable/disable/delete) — AT-UI-SCH-01 juga belum di AT_MAP.md | — (rapikan peta) |
| Entities (task-dependencies/decisions/eval-runs) | ✅ AT-ENT-01..03 (POST+GET list/detail, deny ter-audit, tanpa rute mutasi) | — |
| Workflow run + policy pre-check per step | ✅ AT-44 (+ AT-19/20 lokal flow komposisi) | — |
| Provider registry/kontrak/secret pinning | ✅ AT-45/46/47 + AT-PR-01..06 + AT-ZAI-01/02 (zai-local) | — |
| Workspaces listing | ✅ AT-WS-01 (verify run-60e) — belum di AT_MAP.md | — (rapikan peta) |

**Kesimpulan:** 5 grup endpoint read-path (providers list/detail, workflows list/detail, policy bindings list, orgs list/detail) dan fitur provider real glm-chat belum punya AT formal; 3 ID uji (AT-HG-01..04, AT-WS-01, AT-UI-SCH-01) ada di verify_at.sh tapi hilang dari AT_MAP.md (risiko klaim "AT-x PASS" ambigu).
**Saran R35+:** (1) keputusan pemilik glm-chat → AT kontrak baru; (2) satu AT "read-path parity" untuk GET list/detail di atas (bisa 1 blok gabungan); (3) sinkronkan AT_MAP.md dgn 3 ID di atas (edit menyusul, di luar mandat R34).
