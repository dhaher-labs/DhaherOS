# R01 — Architect Audit: Control Plane DhaherOS (task 60w1-a)
2026-11-15 · Scope: src/index.ts, src/paths.ts, src/flow.ts + header-scan 19 modul src/ (baca langsung, tanpa edit kode).

## Modul & tanggung jawab
1. **index.ts** (1062 ln) — HTTP control plane Bun.serve :3031; **53 pasangan method+path (39 path unik)** dalam SATU handle() (L532–1049): tasks lifecycle, orgs, workflows+policy bindings, providers+secrets, knowledge, memory, events, schedules; boot recovery AT-02 (L139–145); health ok/degraded (L537–559).
2. **paths.ts** (74 ln) — konstanta & kebijakan path deny-by-default: ROOT/WS_ROOT/KNOWLEDGE_ROOT (L5–20), isInside (L34), commandPathViolations heuristik regex (L44–73), cap AT-12 timeout 600/budget 86400/global 7200 (L26–32).
3. **flow.ts** (170 ln) — CLI flow runner multi-step berurutan; env bersih PATH/HOME (L90–93); snapshot sha256 + diff added/modified/deleted (L63–87); report.json; exit 0/1/2. **Tidak memanggil commandPathViolations** (tidak import paths.ts).
4. Pendukung: db.ts (sqlite+state machine+event append-only), executor.ts (spawn/cancel/budget), adapters.ts (whitelist runtime), worker.ts (claim/heartbeat/report+seats.json), org.ts (capability engine), workflow.ts (template+binding), scheduler.ts (trigger internal), knowledge.ts/memory.ts (RAG lifecycle), providers.ts (registry+secret-ref), gateway.ts (:3032 token), entities.ts (dependency/decision/eval), zai_local.ts + 3 mock (LLM lokal/uji).

## 3 risiko arsitektur terbesar
- **R1 — Control plane tanpa auth, bind semua interface.** Bun.serve (index.ts:1051) tidak set hostname → 0.0.0.0; token hanya di gateway.ts:162 (:3032). Siapa pun yang menjangkau :3031 langsung bisa POST /api/tasks (eksekusi shell, index.ts:561), POST /api/secrets (L772), POST /api/scheduler/kill-switch (L938).
- **R2 — Capability enforcement OPT-IN.** index.ts:249–264 hanya memvalidasi capability_context bila caller mengirimnya sendiri; org.ts/checkCapability tidak dipanggil untuk task inline tanpa ctx → "least privilege" bisa dilewati dengan tidak mengirim ctx.
- **R3 — Sandbox path = heuristik string, bukan isolasi.** paths.ts:44–73 blacklist regex (bypass: symlink di workspace yang diikuti executor/flow walk, variabel tanpa literal path, string terpecah); flow.ts menjalankan command apa pun tanpa check ini → boundary policy beda antara API vs CLI.
- Catatan: secret plaintext di sqlite (providers.ts:122–124, upsert L204); router monolitik rentan shadowing urutan (GET /api/orgs/check → cocok mOrg L659 → 404; GET /api/memory/search → mMem L891 → 404); side-effect boot di import-time (index.ts:139–156) mempersulit test.

## 2 rekomendasi konkret
1. **Bind + token auth di :3031.** Ubah Bun.serve (index.ts:1051–1061) → `hostname: "127.0.0.1"` (pola sudah terbukti di gateway.ts:162) + cek token di awal handle() (index.ts:532) untuk semua 53 endpoint; prioritas POST /api/tasks (L561), /api/secrets (L772), /api/scheduler/kill-switch (L938), /api/tasks/:id/claim (L595).
2. **Jadikan capability wajib (deny-by-default nyata).** Ubah index.ts:249–264: POST /api/tasks (L561) & claim (L595) TANPA capability_context valid → 400; verifikasi via org.ts checkCapability di sisi SERVER, bukan dipercaya dari body caller (endpoint kontrol: POST /api/orgs/check L667).

Bukti: enumerasi rute & baris dibaca langsung dari src/index.ts (1062 ln), src/paths.ts (74 ln), src/flow.ts (170 ln).
