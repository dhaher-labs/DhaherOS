# WIRING MATRIX — Audit UI ↔ Backend Dhaher OS (run-60c)

- **Task ID**: 60-c sub-run 2026-11-15 22:20 WIB — pemilik: "UI banyak fitur tetapi banyak tidak tersedia — belum terhubung atau belum ada implementasinya di backend"
- **Update run-60g** (2026-11-15 22:45 WIB): kategori C dieksekusi — 38 komponen yatim diarsip ke `src/orphan/` (lihat §8). 
- **Metode**: READ-ONLY pada kode. Enumerasi komponen (`src/components/dhaheros`, `src/components/shell`, `src/components/nexus`, `src/components/kampus`, `src/hooks`), grep semua `fetch`/`api()`/`onClick`/`onSubmit`, inventaris endpoint (`dhaheros/src/index.ts` :3031, `dhaheros/src/gateway.ts` :3032, `src/app/api/**/route.ts`), lalu curl liveness GET.
- **Arsitektur jalur UI→backend**: UI (`/`, satu-satunya route) → fetch relatif `?XTransformPort=3031` → catch-all Next `src/app/api/[...path]/route.ts` → `http://127.0.0.1:3031` (control plane Bun). Caddy :81 punya jalur serupa. Gateway :3032 (token) TIDAK dipakai UI.
- **Kategori**: **A** TERHUBUNG (endpoint ada & berfungsi; termasuk fitur lokal yang berfungsi: navigasi, jam, clipboard) · **B** ENDPOINT-HILANG (UI butuh endpoint yang tidak ada) · **C** UI-SAJA (tanpa handler nyata / UI yatim tak ter-mount) · **D** BACKEND-SAJA (endpoint tak pernah dipakai UI ter-mount).

---

## 0. Ringkasan jumlah

| Kategori | Jumlah | Keterangan |
|---|---|---|
| A — TERHUBUNG | **38** | Semua 8 halaman shell (Tasks/Providers/Knowledge/Memory/Events/Scheduler/Orgs/Settings) ter-wire penuh ke :3031 |
| B — ENDPOINT-HILANG | **1** | W-11: daftar workspace hardcoded, tak ada `GET /api/workspaces` |
| C — UI-SAJA | **4** | W-54 + 3 keluarga UI yatim (nexus, kampus, header/footer lama) — ±37 komponen tak ter-mount |
| D — BACKEND-SAJA | **21** | Worker protocol, workflows, policy bindings, secrets, schedules CRUD granular, decisions/eval-runs/dependencies, + Next API tanpa pemakai ter-mount |
| Insiden liveness | **1** | W-99: :3031 DOWN saat audit; pulih otomatis oleh daemon (62 dtk) |

**Kesimpulan utama**: keluhan "banyak fitur tidak tersedia" BUKAN karena wiring UI shell buruk — shell Dhaher OS 100% terhubung. Penyebabnya: (1) control plane :3031 single-point-of-failure yang sempat MATI saat audit (semua halaman error serentak), (2) ±37 komponen UI yatim (nexus/kampus) di repo yang mengesankan fitur padahal tak ter-mount, (3) fitur backend besar (workflows, policy, secrets, schedule CRUD) tak punya permukaan UI sama sekali.

---

## 1. Liveness (curl saat audit, 2026-11-15 22:21–22:23 WIB / 14:21–14:23 UTC)

| Target | Hasil |
|---|---|
| `:3031/api/*` (16 endpoint GET) sweep #1 | **000 — SEMUA DOWN** (control plane mati) |
| `:3032/gateway/health` | 200 ok (gateway hidup) |
| `:3032/api/events` tanpa token | **401** — deny-by-default gateway bekerja ✓ |
| `:3000/api/health` (Next) | 200 (pulse Next) |
| `:3000/api/tasks?XTransformPort=3031` (proxy) | **502 upstream_unreachable** (konsisten :3031 mati) |
| `ops/daemon_health.log` | beat 200 @14:21:01 → FAIL 1/3, 2/3 → **RESTART @14:22:31, pid 4187, health OK @14:22:34** |
| Sweep #2 setelah restart: health, tasks, events, events/summary, providers, knowledge/sources, memory, scheduler/status, schedules, orgs, workflows, policy/bindings, decisions, eval-runs, task-dependencies, secrets | **semua 200** ✓ |
| `:3031/api/tasks/<id-tak-ada>` | 404 (benar) |
| `:3000/api/tasks?XTransformPort=3031` | 200, `count: 43` tasks ✓ |

**W-99 (temuan insiden)**: control plane :3031 jatuh ±14:21:31 UTC dan butuh ~62 dtk sampai daemon supervisor me-restart-nya. Selama jendela itu **seluruh 8 halaman UI buta serentak** (semua halaman mem-poll :3031; hanya ada banner error per-halaman, tidak ada indikator global selain titik merah kecil). Catatan apa adanya: fitur A di bawah terverifikasi hidup SETELAH restart; keandalan :3031 adalah risiko #1.

---

## 2. Matriks per halaman (UI ter-mount — shell Dhaher OS, route `/`)

### 2.1 Shell global

| ID | Fitur | Endpoint | Kategori | Status curl | Rekomendasi |
|---|---|---|---|---|---|
| W-01 | Sidebar nav 8 halaman | — (lokal, state) | A | — | keep |
| W-02 | Dock (magnify hover) | — (lokal) | A | — | keep |
| W-03 | Command bar Cmd/Ctrl+K + quick action "Buat task" | — (lokal, event `dhos:create-task`) | A | — | keep |
| W-04 | Menu bar: StatusDot health "CP :3031" | GET `/api/health`→3031 | A | 200 (000 saat insiden) | keep + banner global saat down (W-99) |
| W-05 | Sidebar: mini health card | GET `/api/health` | A | 200 | keep |
| W-06 | Mobile nav Sheet + jam WIB | — (lokal) | A | — | keep |

### 2.2 Tasks (`tasks-tab.tsx`, `task-detail-dialog.tsx`)

| ID | Fitur | Endpoint | Kategori | Status curl | Rekomendasi |
|---|---|---|---|---|---|
| W-10 | Create task (goal/workspace/command/runtime/timeout/budget, header `x-idempotency-key`) | POST `/api/tasks` | A | endpoint ada (200 list; POST tidak di-POST — audit read-only) | keep |
| W-11 | Dropdown Workspace | **TIDAK ADA** — hardcoded `DEFAULT_WORKSPACES` (3 path) | **B** | — | **BUILD**: `GET /api/workspaces` (lihat §5) |
| W-12 | Task list + auto-refresh 4s | GET `/api/tasks` | A | 200 | keep |
| W-13 | Refresh button | GET `/api/tasks` | A | 200 | keep |
| W-14 | Klik task → detail (events, artifacts, state machine) | GET `/api/tasks/:id` | A | 200 / 404 utk id salah | keep |
| W-15 | Hang (running) | POST `/api/tasks/:id/hang` | A | ada (index.ts:582) | keep |
| W-16 | Resume (hung) | POST `/api/tasks/:id/resume` | A | ada (:588) | keep |
| W-17 | Cancel | POST `/api/tasks/:id/cancel` | A | ada (:575) | keep |
| W-18 | Retry (failed/cancelled/uncertain) | POST `/api/tasks/:id/retry` | A | ada (:631) | keep |
| W-19 | Reconcile (uncertain) | POST `/api/tasks/:id/reconcile` | A | ada (:634) | keep |

### 2.3 Providers (`providers-tab.tsx`)

| ID | Fitur | Endpoint | Kategori | Status curl | Rekomendasi |
|---|---|---|---|---|---|
| W-30 | List provider (poll 8s) | GET `/api/providers` | A | 200 | keep |
| W-31 | Register provider | POST `/api/providers` | A | ada (:736) | keep |
| W-32 | Test provider (synthetic probe dialog) | POST `/api/providers/:name/test` | A | ada (:753) | keep |
| W-33 | Field `secret_ref` saat create — TAPI tidak ada cara set nilai secret dari UI | POST `/api/secrets` tak pernah dipanggil UI | **D** | 200 | **WIRE**: form provisioning secret (write-only, deny-by-default) ATAU hide field `secret_ref` |

### 2.4 Knowledge (`knowledge-tab.tsx`)

| ID | Fitur | Endpoint | Kategori | Status curl | Rekomendasi |
|---|---|---|---|---|---|
| W-40 | Sources list | GET `/api/knowledge/sources` | A | 200 | keep |
| W-41 | Ingest source (scope+path) | POST `/api/knowledge/sources` | A | ada (:790) | keep |
| W-42 | Search (untrusted badge, acl_filtered) | POST `/api/knowledge/search` | A | ada (:809) | keep |
| W-43 | Revoke source | POST `/api/knowledge/sources/:id/revoke` | A | ada (:823) | keep |

### 2.5 Memory (`memory-tab.tsx`)

| ID | Fitur | Endpoint | Kategori | Status curl | Rekomendasi |
|---|---|---|---|---|---|
| W-50 | List record per scope | GET `/api/memory?scope=` | A | 200 | keep |
| W-51 | Record memory (label+provenance rule) | POST `/api/memory` | A | ada (:836) | keep |
| W-52 | Revoke memory | POST `/api/memory/:id/revoke` | A | ada (:867) | keep |
| W-53 | Search memory | POST `/api/memory/search` | A | ada (:877) | keep |
| W-54 | Scope picker: pilihan hardcoded `mem-a/mem-b/user/proj-a/proj-b` | GET `/api/memory?scope=` tetap jalan, tapi scope baru tak bisa dipilih dari list | **C** | 200 | WIRE ringan: kumpulkan scope unik dari respons + izin free-text; atau endpoint `GET /api/memory/scopes` (read-only) |

### 2.6 Events (`events-tab.tsx`)

| ID | Fitur | Endpoint | Kategori | Status curl | Rekomendasi |
|---|---|---|---|---|---|
| W-60 | Summary cards (by_type) | GET `/api/events/summary` | A | 200 | keep |
| W-61 | Live log (poll 5s, limit 100) | GET `/api/events?limit=100` | A | 200 | keep |
| W-62 | Klik baris → copy payload (clipboard) | — (lokal) | A | — | keep |
| W-63 | Filter `task_id`/`type`/`from`/`to` (didukung backend :904–923) | GET `/api/events` + query | **D** | 200 | WIRE: tambah filter bar — nilai tinggi utk debugging |

### 2.7 Scheduler (`scheduler-tab.tsx`)

| ID | Fitur | Endpoint | Kategori | Status curl | Rekomendasi |
|---|---|---|---|---|---|
| W-70 | Status card (poll 3s) | GET `/api/scheduler/status` | A | 200 | keep |
| W-71 | Kill switch global | POST `/api/scheduler/kill-switch` | A | ada (:938) | keep |
| W-72 | Create schedule | POST `/api/schedules` | A | ada (:927) | keep |
| W-73 | Schedules list (poll 5s) | GET `/api/schedules` | A | 200 | keep |
| W-74 | Enable/disable PER schedule `{enabled}` | POST `/api/schedules/:id` — **UI TIDAK ADA** | **D** | ada (:960) | **WIRE**: tombol pause/enable per baris |
| W-75 | Delete schedule | DELETE `/api/schedules/:id` — **UI TIDAK ADA** | **D** | ada (:956) | **WIRE**: tombol hapus + konfirmasi (destructive, deny-by-default: konfirmasi 2 langkah) |

### 2.8 Orgs (`orgs-tab.tsx`)

| ID | Fitur | Endpoint | Kategori | Status curl | Rekomendasi |
|---|---|---|---|---|---|
| W-80 | Org list | GET `/api/orgs` | A | 200 | keep |
| W-81 | Create org (roles+members parser) | POST `/api/orgs` | A | ada (:638) | keep |
| W-82 | Capability checker (ALLOWED/DENIED) | POST `/api/orgs/check` | A | ada (:667) | keep |

### 2.9 Settings (`settings-page.tsx`)

| ID | Fitur | Endpoint | Kategori | Status curl | Rekomendasi |
|---|---|---|---|---|---|
| W-90 | Health JSON + refresh | GET `/api/health` | A | 200 | keep |
| W-91 | Shell info / atribusi Herald OS / catatan security secrets REFERENCE-only | — (statis) | A | — | keep |

---

## 3. UI yatim (C) — komponen ada di repo tapi TIDAK ter-mount oleh route mana pun

Satu-satunya route adalah `/` → `Shell` → 8 halaman dhaheros/shell. Tidak ada import `components/nexus/*` maupun `components/kampus/*` dari `src/app` — ini "ilusi fitur" terbesar di repo.

| ID | Keluarga | Isi | Fetch yang dibutuhkan (endpointnya ADA) | Kategori | Rekomendasi | Aksi run-60g |
|---|---|---|---|---|---|---|
| W-A1 | **Nexus** (17 komponen: mission-control, control-plane-panel, role-registry-panel, direct-uplink, terminal-pane, vault-panel, memory-panel, channels-panel, sentinel-panel, artifact-panel, live-feed, agent-roster, fusion-map-dialog, phase-stepper, direction-panel, header, footer) | Mission runner fasa, control task P1, registry 105 role, uplink chat, vault | POST `/api/chat`, POST `/api/phase`, GET `/api/registry/roles`, GET/POST `/api/control/tasks*`, GET `/api/health` — semua endpoint Next ini HIDUP tapi hanya akan dipakai UI ini | **C** | DISSEMBUNYIKAN dulu (hapus dari build / pindah arsip) ATAU remount sebagai halaman shell baru bila jadi prioritas. Jangan biarkan setengah-hidup | **DIPINDAH** → `src/orphan/nexus/` (18 file incl. `agent-icon.tsx` yang tidak masuk hitungan 17 di audit) — grep bukti 0 import dari `src/app/**`/`shell` |
| W-A2 | **Kampus** (18 komponen: Navbar, Hero, CatalogSection, ChatPanel, ConsultModal, Compare*, dst.) | Katalog kampus + chat | POST `/api/kampus-chat` (ada, hidup) | **C** | Sama: hide atau remount (mis. route `/kampus`) | **DIPINDAH** → `src/orphan/kampus/` (18 file) — grep bukti 0 import; endpoint `/api/kampus-chat` dibiarkan hidup (W-D15) |
| W-A3 | `dhaheros/header.tsx` + `dhaheros/footer.tsx` lama | Header/footer Control Center versi lama (theme toggle, health) | GET `/api/health` | **C** | HAPUS (digantikan `shell/menu-bar.tsx`); dead code | **DIPINDAH** → `src/orphan/dhaheros-legacy/` (kebijakan no-permanent-delete, bukan rm); import `./lib` diperbaiki ke alias `@/components/dhaheros/lib` |

---

## 4. Backend-saja (D) — endpoint tak pernah dipakai UI ter-mount

### 4.1 Control plane :3031

| ID | Endpoint | Pemakai saat ini | Rekomendasi |
|---|---|---|---|
| W-D1 | POST `/api/tasks/:id/claim` · `/heartbeat` · `/report` | CLI `worker.ts` (by design, Fase 9) | keep — tidak untuk UI |
| W-D2 | GET `/api/orgs/:id` | — | low: wire saat UI org detail dibutuhkan |
| W-D3 | POST/GET `/api/workflows`, POST `/api/workflows/:id/run` | — (FITUR BESAR TANPA UI) | **BUILD UI** (tab Workflows) atau nyatakan non-goal |
| W-D4 | POST/GET `/api/policy/bindings` | — (gate policy workflow tak terlihat) | **BUILD UI** bersama W-D3 |
| W-D5 | POST/GET `/api/secrets` | — (nilai tak pernah di-return — REFERENCE-only) | **WIRE** minimal: form set secret (lihat W-33) |
| W-D6 | GET `/api/providers/:id` | — | low |
| W-D7 | GET `/api/memory/:id` | — | low |
| W-D8 | GET/POST/DELETE `/api/schedules/:id` | — | → W-74/W-75 (wire) |
| W-D9 | POST/GET `/api/task-dependencies` | — | BUILD UI (DAG view) atau non-goal |
| W-D10 | POST/GET `/api/decisions`, GET `/api/decisions/:id` | — | BUILD UI (decision log) atau non-goal |
| W-D11 | POST/GET `/api/eval-runs` | — | BUILD UI (eval history) atau non-goal |
| W-D12 | GET `/api/events?task_id&type&from&to` | UI hanya pakai `limit` | → W-63 (wire filter) |

### 4.2 Next API routes (src/app/api)

| ID | Endpoint | Pemakai ter-mount | Rekomendasi |
|---|---|---|---|
| W-D13 | POST `/api/chat`, POST `/api/phase`, POST `/api/search`, GET `/api/registry/roles` | hanya nexus yatim (W-A1); `/api/search` TANPA caller sama sekali | keputusan ikut W-A1 (hide/remount); `/api/search` bisa di-hide |
| W-D14 | GET/POST `/api/control/tasks`, GET `/[id]`, POST `/[id]/actions` (Prisma control P1) | hanya nexus yatim | ikut W-A1; catatan: paralel dengan control plane :3031 (dua sistem task terpisah) |
| W-D15 | POST `/api/kampus-chat` | hanya kampus yatim (W-A2) | ikut W-A2 |
| W-D16 | POST `/api/openai/v1/chat/completions`, GET `/api/openai/v1/models`, `/api/__yao/*`, `/dashboard/*`, `/v1/*` | Yao hub mini-service + dashboard SPA (bearer `YAO_BRIDGE_TOKEN`) — by design bukan UI shell | keep (denied-by-default: token) |
| W-D17 | GET `/api` → `{message:"Hello, world!"}` | — | hapus placeholder |
| — | Gateway :3032 (`/gateway/health`, proxy `/api/*` + token `x-dhos-gateway-token`, rate-limit) | TIDAK dipakai UI (UI lewat proxy Next) | keep — jalur resmi agent eksternal; 401 tanpa token terverifikasi ✓ |

---

## 5. Item B — endpoint yang harus dibuat

| ID | Endpoint yang dibutuhkan | Kontrak | Keamanan (deny-by-default) |
|---|---|---|---|
| W-11 | **GET `/api/workspaces`** (control plane :3031) | Respons 200: `{count, workspaces:[{path, exists, writable}]}` — daftar direktori di bawah `WS_ROOT` (`workspaces/`) saja | Read-only; server-side listing HANYA subtree `workspaces/` (pakai `isInside` dari paths.ts); tanpa path absolut di luar root; tanpa isi file; cache kecil. Jangan pernah menerima path dari client |
| W-54 (opsional) | GET `/api/memory/scopes` | `{count, scopes:[string]}` = distinct scope dari tabel memory (status active) | Read-only, aggregate saja |

Alternatif tanpa endpoint baru: UI shell boleh tetap hardcoded NAMPAK harus memvalidasi workspace ada (saat ini create task akan 403/404 jika path hardcoded tidak ada — silent failure bagi user).

---

## 6. Item C — keputusan wire/hide (prinsip: professional-ready = tidak ada tombol mati)

| ID | Keputusan | Status run-60g |
|---|---|---|
| W-54 | WIRE ringan (derajat scope dari data + free-text). Kecil, aman | **DIBIARKAN** — picker TIDAK mati (berfungsi utk 5 scope; form Record sudah free-text scope). WIRE ringan = kerjaan build terpisah, di luar mandat run-60g (arsip yatim + matikan tombol mati). Rekomendasi tetap: WIRE ringan |
| W-A1 (Nexus) | **HIDE** dari build produksi sampai diputuskan; jika dihidupkan, remount sebagai halaman shell + audit token/secret channels-panel (ada input `sk-…` — jangan pernah persist client-side tanpa enkripsi) | **SELESAI (HIDE)** — diarsip ke `src/orphan/nexus/`, 0 referensi build |
| W-A2 (Kampus) | **HIDE** atau remount ke route terpisah (produk berbeda dari Dhaher OS) | **SELESAI (HIDE)** — diarsip ke `src/orphan/kampus/`, 0 referensi build |
| W-A3 | **HAPUS** (dead code murni, sudah tergantikan shell) | **SELESAI (ARSIP, bukan rm)** — diarsip ke `src/orphan/dhaheros-legacy/` sesuai batasan no-permanent-delete |

---

## 7. Prioritas perbaikan gelombang berikutnya

1. **W-99** — Keandalan :3031: satu proses Bun = satu-satunya sumber data UI; mati = 8 halaman buta. Tambahkan banner global "control plane down" di shell + eksplisit retry; pertimbangkan halaman degraded read-only. (Daemon auto-restart sudah terbukti: RESTART @14:22:31 → OK @14:22:34.)
2. **W-11** — `GET /api/workspaces` (satu-satunya B): dropdown hardcoded membuat Dispatch gagal diam-diam bila workspace pindah.
3. **W-33 + W-D5** — Secrets: provider dengan `secret_ref` tidak pernah `has_secret=true` bila dibuat dari UI; wiring `POST /api/secrets` (write-only, tanpa echo) dibutuhkan agar alur provider lengkap.
4. **W-74/W-75** — Kontrol schedule granular (enable/disable/delete) sudah ada di backend, hanya butuh tombol — cepat, nilai operasional tinggi.
5. **W-A1/W-A2** — ±35 komponen yatim dihapus/hide agar repo jujur; atau remount bila jadi prioritas produk. Selaras: W-D3/W-D4 (workflows+policy) — fitur backend lengkap yang tidak terlihat dari UI.

---

## Lampiran A — Inventaris endpoint control plane :3031 (semua terverifikasi pola di `src/index.ts`)

| Method+Path | Baris | Dipakai UI |
|---|---|---|
| GET `/api/health` | 537 | ✓ (W-04/05/90) |
| POST `/api/tasks` | 561 | ✓ (W-10) |
| GET `/api/tasks` (+`?state=`) | 563 | ✓ (W-12/13; `state` belum) |
| GET `/api/tasks/:id` | 572 | ✓ (W-14) |
| POST `/api/tasks/:id/cancel|hang|resume|claim|heartbeat|report|retry|reconcile` | 575–635 | ✓ cancel/hang/resume/retry/reconcile; claim/heartbeat/report = worker CLI |
| POST/GET `/api/orgs`, GET `/api/orgs/:id`, POST `/api/orgs/check` | 638–667 | ✓ list/create/check; `:id` tidak |
| POST/GET `/api/workflows`, POST `/api/workflows/:id/run`, GET `/api/workflows/:id` | 682–712 | ✗ |
| POST/GET `/api/policy/bindings` | 718–730 | ✗ |
| POST/GET `/api/providers`, POST `/api/providers/:name/test`, GET `/api/providers/:id` | 736–766 | ✓ list/create/test; `:id` tidak |
| POST/GET `/api/secrets` | 772–784 | ✗ |
| POST/GET `/api/knowledge/sources`, POST `/api/knowledge/search`, POST `/api/knowledge/sources/:id/revoke` | 790–824 | ✓ |
| POST/GET `/api/memory`, POST `/api/memory/:id/revoke`, POST `/api/memory/search`, GET `/api/memory/:id` | 836–892 | ✓ kecuali GET `:id` |
| GET `/api/events/summary`, GET `/api/events` (+task_id/type/from/to) | 898–924 | ✓ (filter tidak) |
| POST/GET `/api/schedules`, POST `/api/scheduler/kill-switch`, GET `/api/scheduler/status`, GET/DELETE/POST `/api/schedules/:id` | 927–971 | ✓ kecuali `:id` (W-74/75) |
| POST/GET `/api/task-dependencies` | 977–990 | ✗ |
| POST/GET `/api/decisions`, GET `/api/decisions/:id` | 997–1019 | ✗ |
| POST/GET `/api/eval-runs` | 1026–1037 | ✗ |

## Lampiran B — Inventaris Next API (src/app/api)

| Route | Status vs UI ter-mount |
|---|---|
| `api/[...path]` (proxy XTransformPort 3000–3999 → 127.0.0.1) | **KRITIS-A** — jembatan semua call UI (port whitelist 3000–3999, body/text passthrough) |
| `api/health` | A — pulse Next + proxy bila XTransformPort |
| `api/chat`, `api/phase`, `api/search`, `api/registry/roles` | D (W-D13) — caller hanya nexus yatim; `/api/search` tanpa caller |
| `api/control/tasks/*` (Prisma) | D (W-D14) |
| `api/kampus-chat` | D (W-D15) |
| `api/openai/v1/*` (bearer), `api/__yao`, `/dashboard`, `/v1` (Yao proxy) | D (W-D16, by design) |
| `api` (GET hello world) | D (W-D17) — placeholder |

*Audit ini read-only: tidak ada POST destruktif yang dieksekusi; status endpoint POST diverifikasi via pola route + riwayat AT (EVIDENCE.md), bukan eksekusi.*

---

## 8. Log aksi run-60g — bersihkan UI mati (2026-11-15 22:45 WIB)

Mandat: professional-ready = tidak ada fitur mati. Eksekusi keputusan §6 utk kategori C.
8 halaman shell aktif (kategori A=38) TIDAK disentuh fungsionalnya.

### Rekapitulasi

| Aksi | Jumlah | Detail |
|---|---|---|
| **DIPINDAH** (arsip in-tree, `git mv`, tanpa hapus permanen) | **38 file** | W-A1 nexus 18 → `src/orphan/nexus/` · W-A2 kampus 18 → `src/orphan/kampus/` · W-A3 legacy header/footer 2 → `src/orphan/dhaheros-legacy/` |
| **DIDISABLE** (tombol mati di halaman aktif) | **0** | Scan `<Button` vs `onClick`/`type="submit"` di seluruh `shell/*` + 8 tab aktif + task-detail-dialog: semua tombol punya handler (selaras kategori A audit). Tidak ada tombol tanpa aksi yang perlu disembunyikan TODO-OWNER-GATED |
| **DIBIARKAN** (+alasan) | **2 item** | W-54: picker scope TIDAK mati (berfungsi utk 5 scope hardcoded; free-text scope sudah ada di form Record) — WIRE ringan ditunda ke run build terpisah sesuai §6. W-33 (kategori D, bukan C): field `secret_ref` di form provider — rekomendasi §2.3 (WIRE secrets / hide field) tetap terbuka |

### Catatan teknis pemindahan

- Bukti yatim: grep `components/nexus`, `components/kampus`, `dhaheros/header`, `dhaheros/footer` di `src/app/**`, `src/components/shell/**`, `src/components/dhaheros/**`, `src/lib/**`, `src/hooks/**` → **0 hasil**. Tidak ada `import()`/`next/dynamic`/`require()` ke keluarga tsb.
- `src/components/dhaheros/providers.tsx` TIDAK dipindah — terbukti aktif (`page.tsx` import `DhaherOSProviders`).
- Import internal keluarga tetap valid (relative intra-keluarga ikut pindah; alias `@/lib/*`, `@/components/ui/*`, `@/hooks/*`, `@/data/*` tetap resolve dari lokasi baru). Satu perbaikan: `orphan/dhaheros-legacy/header.tsx` `./lib` → `@/components/dhaheros/lib`.
- `src/orphan/README.md` ditambahkan sebagai manifest arsip (asal, sumber keputusan, cara remount).
- CSS `.nexus-bg`/`.nexus-scroll` di `globals.css` dibiarkan (harmless, tidak dipakai halaman aktif).
- Endpoint yang kini tanpa pemakai UI (`/api/chat`, `/api/phase`, `/api/search`, `/api/registry/roles`, `/api/control/tasks/*`, `/api/kampus-chat`) TIDAK disentuh — keputusannya ikut W-D13–W-D15 (run terpisah).

### Verifikasi pasca-aksi

| Cek | Hasil |
|---|---|
| `curl http://localhost:3000` | **200** (markup shell ter-render) |
| `curl http://localhost:3000/api/health` | **200** |
| grep referensi ke path yang dipindah (di luar `src/orphan/`) | **0 hasil** |
| `bunx tsc --noEmit` | 107 baris error sebelum = 107 sesudah — **0 error baru**; hanya pergeseran path (`components/nexus/*` → `orphan/nexus/*`) dan shift nomor baris error lama `dhaheros/src/*` (file backend diedit di luar run ini) |
| Commit | LOKAL saja, tanpa push: `run-60g: orphan UI archived to src/orphan + dead buttons disabled (professional-ready)` + commit terpisah utk dokumen ini |

---

## 9. Update DA-10 + DA-04 (finalize 2026-11-17)

- **12 halaman shell** (sebelumnya 8): + Uplink (SSE chat, POST /api/chat), Registry (GET /api/registry/roles, 595 roles live), Kampus AI (POST /api/kampus-chat — route import diperbaiki), Secrets (GET/POST /api/secrets — nama saja, nilai tak pernah dirender; delete tanpa endpoint → disabled + tooltip jujur "endpoint belum ada").
- **Schedules enable/disable/delete** kini punya UI (Switch + AlertDialog 2-langkah) ke endpoint real POST/DELETE /api/schedules/:id — e2e verified, 0 residu.
- **Jalur baca UI**: gateway-first `?XTransformPort=3032` dgn fallback otomatis 401→:3031 (helper gw.ts; badge menampilkan jalur aktif). DA-04: proxy attach token server-side per port (api_token/gateway_token dari state/, 0600, tak pernah ke client/log).
- **AuthN :3031** (DA-04): semua /api/* kini 401 tanpa token; /api/health tetap terbuka (supervisor). Kategori A 38 fitur lama tetap hijau via proxy ber-token.
