# R41 — Crypto Review (task 60w8-e)
2026-11-15 · Read-only · Bukti file:line · ✅ OK / ⚠️ risiko / ❌ gap.

**sha256** — semua untuk integritas/dedupe, bukan password → SHA-256 plain cukup (tanpa KDF):
✅ Diff snapshot workspace: flow.ts:72 sha256 per file (manifest) → diff before/after flow.ts:78-86; dir laporan di-exclude flow.ts:67.
✅ RAG provenance: knowledge.ts:50 helper sha256(); source_sha256=version (123,127) + per-chunk (133).
✅ Audit provider-test: providers.ts:434 payload_sha256 → event provider_test (467,601); payload asli tidak disimpan.

**Random ID**
✅ Nol Math.random di src/ (grep = 0 match); semua id `crypto.randomUUID()` (CSPRNG v4): memory.ts:155, workflow.ts:134/192/329, scheduler.ts:103, db.ts:131 (trace_id), entities.ts:113/205/289, index.ts:358, org.ts:170/175/185, knowledge.ts:122/133. UUID tidak dipakai sebagai token — OK.

**Token compare (gateway :3032)**
✅ timingSafeEqual (gateway.ts:26,150); beda panjang → burn timing dengan timingSafeEqual(a,a) (gateway.ts:147).
⚠️ Branch length-check tetap membocorkan PANJANG token via timing (isi tidak). Mitigasi ringan: bandingkan sha256(provided) vs sha256(expected) — fixed-length, tetap timing-safe.
✅ Deny-by-default: token belum diprovision → semua 401 + event gateway_denied (gateway.ts:196-206); nilai dibaca server-side dari tabel secrets (gateway.ts:103) dan tak pernah di-log (203,245).

**Secret storage di db — gap utama**
❌ Plaintext: `secrets.value TEXT NOT NULL` (providers.ts:122-126); setSecret menyimpan apa adanya (providers.ts:206, maks 512 char). Disk: data/dhaheros.db (+-wal/-shm) mode 0644 (stat) — world-readable; backup.sh:65-73 VACUUM INTO menyalin secrets plaintext ke backups/<ts>/dhaheros.db (0644). grep chmod/umask di repo = 0 match.
✅ Zero-echo konsisten: GET /api/secrets hanya nama (providers.ts:213-216); POST balik masked tanpa nilai (index.ts:831); event secret_set hanya nama (providers.ts:209); credential header hanya hop-1 origin-pinned (providers.ts:483-487); secret-scan menolak sumber knowledge berpola secret (knowledge.ts:54-56,107-118).

**Mitigasi rancangan (urutan biaya)**
1. Murah: chmod 0600 db+wal+shm & snapshot backup; `umask 077` di start_daemon.sh/backup.sh.
2. Encrypt-at-rest ringan: key file 0600 di luar repo (mis. ~/.dhaheros/secret.key, dibaca saat start) → setSecret/readSecret dibungkus AES-256-GCM (node:crypto), simpan `enc:v1:<nonce>|<ct>`; dekripsi hanya in-memory di 2 titik baca (gateway.ts:103, providers.ts:424); rotasi gateway_token pasca-migrasi.
3. Opsional: HMAC untuk sha256 provenance bila threat model naik. Pola REFERENCE (nama saja di registry) tidak berubah — perubahan terlokalisasi di setSecret + 2 pembacaan nilai.
