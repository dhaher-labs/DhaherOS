# EVIDENCE — DA-10 (batch 2, agent 2-e) — UI mount orphan AI-chat/registry + schedules CRUD + secrets page

- **Task ID**: 2-e (Deep Audit v1 → DA-10): "UI: mount orphaned nexus/kampus AI-chat + role registry into shell; per-schedule enable/disable/delete + secrets page; route via :3032".
- **Tanggal**: 2026-11-16 (WIB)
- **Lingkup file yang disentuh** (semua di frontend, TANPA menyentuh `dhaheros/src/*`, `src/app/api/[...path]/route.ts`, spine docs):
  - BARU: `src/components/dhaheros/gw.ts`, `uplink-tab.tsx`, `registry-tab.tsx`, `kampus-ai-tab.tsx`, `secrets-tab.tsx`
  - EDIT: `src/components/shell/pages.tsx` (4 halaman baru terdaftar; 8 halaman lama tidak berubah urutan/fungsi), `src/components/shell/dock.tsx` (guard overflow mobile pill, desktop identik), `src/components/dhaheros/scheduler-tab.tsx` (tambahan kontrol per-baris), `src/app/api/kampus-chat/route.ts` (1 baris: path import JSON salah → diperbaiki, lihat §1.3)
  - ARsip orphan yang di-MOUNT apa adanya: `src/orphan/nexus/role-registry-panel.tsx`, `src/orphan/nexus/agent-icon.tsx` (diff vs `src/components/nexus/*` → identik byte-per-byte)

---

## 1. Komponen di-mount (komponen → endpoint → bukti)

### 1.1 Uplink — Nexus Direct Uplink (W-A1 remount)
| Item | Nilai |
|---|---|
| Komponen | `src/components/dhaheros/uplink-tab.tsx` (adaptasi inline dari `src/orphan/nexus/direct-uplink.tsx` — dialog → panel halaman; logika SSE + agent radio + injeksi lessons/weights dipertahankan) |
| Endpoint | `POST /api/chat` (Next static route, SSE streaming — BUKAN lewat proxy, tidak butuh XTransformPort) |
| Bukti live | `curl -X POST /api/chat {"agentId":"commander",...}` → stream `data: {"t":"agent_start","agent":"commander"}` → `{"t":"delta","text":"READY"}` → `{"t":"agent_end"}` — **200** (dev.log: `POST /api/chat 200 in 465ms`) |
| Bukti mount | string `uplink idle` ada di chunk `​.next/dev/static/chunks/*.js` (grep = 1 file); label nav "Uplink" ada di SSR HTML `GET /` |
| Data | Nyata — respons LLM streaming via `chatRouted` (`@/lib/server`, channel Z-AI fallback). Tidak ada mock. Error transport dirender inline di transkrip (bukan sukses palsu) |

### 1.2 Registry — Role Registry 595 role (W-A1 remount)
| Item | Nilai |
|---|---|
| Komponen | `src/components/dhaheros/registry-tab.tsx` → mount utuh `src/orphan/nexus/role-registry-panel.tsx` (search debounce, filter 27 divisi × 5 tier, pagination, detail dialog) |
| Endpoint | `GET /api/registry/roles` (Next static route, server-side filter dari `src/data/dhaheros/roles.json` + `registry.json`) |
| Bukti live | `curl /api/registry/roles?limit=1` → `{"ok":true,"total":595,...}` — **200** (dev.log: `GET /api/registry/roles?limit=1 200`) |
| Bukti mount | string `ROLE REGISTRY` ada di chunk client; label nav "Registry" di SSR HTML |

### 1.3 Kampus AI — Asisten Katalog (W-A2 remount)
| Item | Nilai |
|---|---|
| Komponen | `src/components/dhaheros/kampus-ai-tab.tsx` (adaptasi inline dari `src/orphan/kampus/ChatPanel.tsx` — widget floating → panel halaman; riwayat IndexedDB `@/lib/kampus/chat-store`, quick chips, renderer jawaban, CTA WhatsApp `waLink` dipertahankan) |
| Endpoint | `POST /api/kampus-chat` (Next static route, grounded pada `public/data/campuses.json` — 67 institusi, 529 program) |
| **Perbaikan 1 baris** | Route ini SEBELUMNYA MATI: `Module not found: Can't resolve '@/public/data/campuses.json'` (alias `@/*`→`./src/*`, file ada di root `public/`). Diperbaiki → `import campusData from "../../../../public/data/campuses.json"` (1 baris, bukan perubahan logika). Terdokumentasi di dev.log: error lama → `POST /api/kampus-chat 500` (sebelum fix), `POST /api/kampus-chat 200 in 7.7s` (sesudah fix) |
| Bukti live | `curl -X POST /api/kampus-chat {"messages":[{"role":"user","text":"kampus informatika di Jakarta"}],...}` → `{"text":"Kampus di Jakarta yang terdaftar di katalog...Universitas Al-Azhar Indonesia...","sourceIds":["uai","universitas-lia","unas","ubhinus"],"mode":"kilo","model":"reflection/beam-free","intent":"search"}` — **200** |
| Bukti mount | string `Asisten Katalog Kampus` di chunk client; label nav "Kampus AI" di SSR HTML |
| Data | Nyata & grounded — jawaban dari katalog; sourceIds ditampilkan sebagai chip ID mentah (tanpa bundling katalog 3.3 MB ke client — ID apa adanya, bukan nama karangan) |

---

## 2. Kontrol per-schedule (W-74/W-75) — pemetaan endpoint NYATA

Ditambahkan di halaman Scheduler yang sudah ada (`scheduler-tab.tsx`, baris schedule — tanpa refactor halaman lain):

| Kontrol UI | Endpoint nyata :3031 | Status verifikasi (curl e2e) |
|---|---|---|
| Switch enable/disable per baris | `POST /api/schedules/:id` body `{enabled:boolean}` (index.ts:992–1003) | ✅ dibuat schedule sementara `da10-ui-verify` → disable → `{"schedule":{...,"enabled":...}}` 200; enable → 200; endpoint berperilaku sesuai kontrak |
| Delete + AlertDialog konfirmasi 2 langkah (destructive) | `DELETE /api/schedules/:id` (index.ts:988–991) | ✅ `curl -X DELETE .../api/schedules/<id>` → `{"deleted":true,"id":"10440ea7-...","name":"da10-ui-verify"}` — schedule uji dihapus, tidak ada residu (list kembali hanya `daily-self-audit`) |
| (sudah ada, disentuh nol) | `GET /api/schedules` | ✅ tetap 200 |
| (sudah ada, disentuh nol) | `POST /api/schedules`, `GET/POST /api/scheduler/status|kill-switch` | ✅ tidak diubah |

Tidak ada tombol schedule yang disable-palsu: **semua kontrol memanggil endpoint yang benar-benar ada**. Kegagalan ditampilkan via toast error (mis. 409/400 dari state machine), bukan sukses palsu.

---

## 3. Secrets page — bukti mask & write-only

`src/components/dhaheros/secrets-tab.tsx`, endpoint `GET/POST /api/secrets` (:3031):

1. **List nama saja**: `GET /api/secrets` → `{count, secrets:[{name, has_value}]}` — terverifikasi live: 4 entri (`da10-ui-verify`, `gateway_token`, `oai-test-secret`, `prov-test-secret`), **tidak ada field value dalam respons** (pola backend `listSecrets()` providers.ts:167).
2. **Bukti POST tidak echo**: `curl -X POST /api/secrets {"name":"da10-ui-verify","value":"<redacted-dummy>"}` → respons hanya `{"name":"da10-ui-verify","stored":true}` — nilai TIDAK dikembalikan (nilai uji sendiri pun tidak dicetak di dokumen ini).
3. **Bukti nilai tidak bocor lewat GET**: `grep -c "<nilai-dummy-uji>"` pada seluruh respons GET → **0 kemunculan** (nilai dummy uji sengaja tidak dicetak di dokumen ini — prinsip yang sama dengan secret sungguhan: nilai tidak pernah muncul di log/dokumen).
4. **Bukti mask di UI**: input nilai = `<Input type="password" autoComplete="new-password">` (ter-mask; placeholder `••••••••••••`); state plaintext hanya hidup selama dialog terbuka, di-wipe di `closeDialog()` (dipanggil di submit sukses, Batal, dan close) — tidak pernah dirender ke DOM, tidak pernah ke localStorage/log.
5. **Delete jujur 404-fact**: `DELETE /api/secrets` **TIDAK ADA** di `dhaheros/src/index.ts` (hanya POST:804 dan GET:816; grep `deleteSecret` = 0) → tombol Hapus per baris `disabled` + Tooltip shadcn: **"endpoint belum ada — DELETE /api/secrets tidak tersedia di :3031"** — bukan sukses palsu.
6. UI juga menampilkan badge `via :3032|:3031` (lihat §4) dan kartu Keamanan yang menyatakan kontrak REFERENCE-only.

Catatan residu jujur: entri `da10-ui-verify` (value dummy) sengaja ditinggalkan sebagai bukti POST; karena endpoint delete memang belum ada, pembersihan manual via sqlite/CLI di luar run ini.

---

## 4. Routing :3032 (gateway) — hasil jujur

- Preferensi tugas: reads lewat `?XTransformPort=3032`. **Fakta terverifikasi**: gateway :3032 menolak semua `/api/*` dengan **401** `{"error":"unauthorized (gateway)"}` karena header `x-dhos-gateway-token` tidak di-attach oleh proxy Next (dimiliki agent paralel; uji fresh: `curl /api/secrets?XTransformPort=3032` → `HTTP:401`).
- Implementasi: helper baru `gw.ts` → **gateway-first dengan fallback 401**: reads coba :3032 → bila 401 → retry :3031; writes langsung :3031 (jalur terbukti). Halaman Secrets menampilkan badge `via :3032` (teal) / `via :3031` (zinc) + tooltip penjelasan — jujur menunjukkan jalur yang benar-benar melayani.
- **Verifikasi final memakai fallback :3031** (sesuai instruksi): semua data pada Secrets/Registry/Uplink/Kampus ter-serve 200. Bila agent paralel menambah token-attach, reads otomatis naik ke :3032 tanpa perubahan kode UI.

## 5. Lint & tsc

- `bun run lint` (repo-wide): **8 error + 18 warning — SEMUA pre-existing, nol berasal dari file yang saya buat/edit**. Rinciannya ada di `archive-d9-skills/**`, `scripts/*.js` (no-require-imports), dan komponen kampus duplikat `src/components/kampus/*` + `src/orphan/kampus/*` (set-state-in-effect + img warnings) — file-file itu tidak saya sentuh.
- ESLint scoped ke 9 file yang saya sentuh (`gw.ts`, 4 tab baru, `scheduler-tab.tsx`, `pages.tsx`, `dock.tsx`, `api/kampus-chat/route.ts`): **0 error, 0 warning**.
- `bunx tsc --noEmit`: 85 error repo-wide (baseline pre-existing; run-60g mencatat ~107) — **0 error pada file DA-10** (grep path file saya = kosong).

## 6. Tidak ada label "demo" — semua endpoint nyata

Setiap komponen yang di-mount memakai endpoint yang terbukti hidup (`/api/chat` SSE 200, `/api/registry/roles` 200 total=595, `/api/kampus-chat` 200 grounded, `/api/secrets` 200, `/api/schedules/:id` POST/DELETE 200). Satu-satunya keterbatasan yang dinyatakan jujur di UI (bukan demo): tombol delete secret dinonaktifkan karena endpoint-nya memang belum ada (tooltip "endpoint belum ada"), dan chip `src:<id>` pada Kampus AI menampilkan ID sumber mentah karena katalog 3.3 MB sengaja tidak di-bundle ke client.

## 7. Non-regresi 38 fitur kategori A

- `GET /api/tasks?XTransformPort=3031` → **200** (verify command dari mandat terpenuhi).
- `GET /` → **200**; nav SSR memuat 12 halaman (8 lama + 4 baru); `PAGES.length` di Settings otomatis 12.
- dev.log terbaru tanpa `⨯`/`Module not found` baru (2 error lama di log adalah kampus-chat SEBELUM fix 1 baris, kini 200).
- 8 halaman lama tidak diubah logikanya; perubahan `dock.tsx` hanya guard overflow mobile (`max-md:*`, desktop identik).

## 8. Caveat / keterbukaan

1. Duplikasi keluarga komponen (`src/components/nexus|kampus` DAN `src/orphan/nexus|kampus` ada bersamaan di working tree — kondisi pre-existing dari state git/agent lain). Saya mount dari `@/orphan/...` sesuai mandat; diff kedua salinan identik, tidak ada file yang saya hapus.
2. `src/components/kampus/*` masih terekspos ke lint/tsc error pre-existing — di luar mandat DA-10 (bukan file saya), tidak disentuh.
3. Endpoint `DELETE /api/secrets` belum ada → butuh backend run terpisah bila ingin hapus secret dari UI.
4. Gateway :3032 belum melayani UI sampai proxy meng-attach token (agent paralel) — UI sudah siap gateway-first; hari ini semua reads ter-serve via :3031 (badge `via` di halaman Secrets membuktikan jalur aktif).
5. Schedule uji `da10-ui-verify` dibuat dan dihapus (tidak ada residu); secret uji `da10-ui-verify` dibuat (residu nama-only, tanpa delete endpoint — dinyatakan di §3.6).
