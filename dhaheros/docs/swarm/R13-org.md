# R13 — Org/Capability Gate Audit (task 60w3-c)
2026-11-15 · Metode: statis src/org.ts, src/index.ts, src/entities.ts, src/knowledge.ts + curl live :3031 (read-only + POST /api/orgs/check). Tanpa ubah kode.

## Verifikasi temuan lama
1. **R01 KONFIRMASI (line drift 249→272).** index.ts:272 `if (body.capability_context !== undefined)` — checkCapability (org.ts:244-279) hanya jalan bila CALLER mengirim ctx; tanpa ctx task dibuat tanpa cek. Log: `task_denied(missing_capability)=0` → jalur opt-in tak pernah terpakai.
2. **R04 KONFIRMASI (live).** entities.ts:249/312 `if (opts.org && opts.subject)` — org TANPA subject → skip ACL DAN skip filter scope. Curl: `GET /api/decisions?org=org-alpha` → 200 count 1; `?org=bogus-org-xyz` → 200 SEMUA baris (org tak divalidasi); sama di /api/eval-runs. Kontras: `...&subject=intruder-x` → 403 `cross_scope_read_denied`. GET /api/decisions/:id (index.ts:1043-1048) tanpa ACL sama sekali.
3. **AT-CC-01 invalidate-on-revoke: mechanism OK, event janji tak dipenuhi.** revokeSource → cacheInvalidateAll() (knowledge.ts:317, count di payload knowledge_revoked L324; event live id=113: `cache_invalidated:0` — cache kosong saat itu; tidak ada event nonzero). ingest → cacheInvalidateScope (knowledge.ts:145) TAPI event `knowledge_cache_invalidated` (janji komentar L170) tak pernah di-emit. Safety net: cache hit tetap recheck ACL per kandidat (knowledge.ts:233-256) — revoke tetap aman walau cache basi.

## Peta endpoint: gated vs terbuka
| Endpoint | Gate | Bukti |
|---|---|---|
| POST /api/tasks + capability_context | ✅ diverifikasi SERVER-side | index.ts:275 → org.ts:298 |
| POST /api/tasks TANPA ctx | ❌ terbuka (opt-in) | index.ts:272 |
| POST /api/orgs/check | ✅ verify-only; deny tetap HTTP 200 + event capability_denied | index.ts:702-703; curl: no_member & bad_request allowed=false |
| POST knowledge ingest/search/revoke | ❌ `knowledge.ingest/search/revoke` TIDAK pernah di-enforce | index.ts:815-853; komentar L859 "no capability gate built-in" |
| secrets, kill-switch, providers, workflows, policy/bindings, memory*, claim/report/retry/reconcile/hang/resume, cancel, POST decisions/eval-runs, task-dependencies | ❌ terbuka; `task.cancel` & `org.manage` (org.ts:11-20) tak dipakai di mana pun | index.ts:600-1018 |
| GET /api/orgs, /api/orgs/:id | ❌ struktur org+member terbaca siapa pun | index.ts:679-689 |
| decisions/eval-runs ACL | ⚠️ hanya aktif bila org DAN subject keduanya ada | entities.ts:248-257, 311-320 |

Bind tetap `*:3031` tanpa auth (ss: `LISTEN *:3031`; index.ts:1076 tanpa hostname) — semua gate di atas bisa di-skip dari jaringan. Audit capability sehat: capability_check=18, capability_denied=12 (capability_not_in_role=8, no_member=3, bad_request=1).

## 3 rekomendasi teratas
1. Wajibkan capability_context di POST /api/tasks (400 bila absen; index.ts:272) + enforce knowledge.revoke/ingest di index.ts:815/848.
2. Tutup bypass R04: `org` tanpa `subject` → 400/403 (entities.ts:249, 312) + ACL di GET /api/decisions/:id.
3. Emit `knowledge_cache_invalidated` dari cacheInvalidateScope/All (knowledge.ts:192-207) agar invalidate-on-revoke terbukti nonzero.
