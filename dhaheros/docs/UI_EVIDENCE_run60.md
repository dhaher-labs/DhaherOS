# UI Evidence — Run 60j (2026-11-15 23:05–23:10 WIB)

Browser e2e (headless, viewport 1440×900) terhadap UI Dhaher OS di `http://localhost:3000` (Next.js dev). Control plane `:3031` diuji apa adanya; **tidak ada restart/klik pada data milik sistem** selama pengujian.

## Ringkasan

| # | Langkah | Bukti (file) | Hasil | Catatan visual |
|---|---------|--------------|-------|----------------|
| 1 | Buka `/` — boot → shell tampil | `01-home.png` | **PASS** | Shell penuh render: header + pill CP, nav 9 halaman, form Dispatch (Goal/Workspace/Provider/Runtime/Timeout/Budget), panel last-dispatched, dock bawah, 3 task lama terlihat. Tidak ada layout rusak. |
| 2 | Isi goal "Jelaskan control plane dalam satu kalimat", provider **zai-local**, timeout 60s, klik Dispatch | `02-dispatch.png`, `03-last-dispatched.png` | **PASS** | Task `60cb678a-9` RUNNING → **SUCCEEDED ~21 dtk** via polling UI. Detail dialog menampilkan bukti LLM nyata: event `llm_call_succeeded` — provider `zai-local`, model **glm-4-plus**, `call_ms 940`, `content_bytes 179`; `task_succeeded (llm_response_ok)`; artifacts `llm_content.txt/llm_response.json/meta.json`. Jawaban LLM (bahasa Indonesia, verifikasi via artifact) benar & relevan. Panel last-dispatched menampilkan status SUCCEEDED. |
| 3 | Tab Scheduler: daftar + kill-switch | `04-schedules.png` | **PASS (kosong = sesuai backend)** | Kill-switch **checked (ON)**, form create tersedia. Daftar "No schedules defined" — backend `GET /api/schedules` → `count: 0` (bukan bug UI). |
| 3b | Buat schedule test sendiri `run60j-test` (interval 5s) via UI → Pause → Delete (data sendiri, bukan milik sistem) | `04b-schedule-created.png`, `04c-schedule-paused.png`, `04d-schedules-after-cleanup.png` | **PASS** | Toast "created" → tombol berubah Pause/Delete; setelah Pause → tombol jadi **Enable**; Delete **butuh konfirmasi 2-klik** ("Confirm delete") — desain aman. Backend kembali `count: 0` (bersih). |
| 4 | Tab Workflows: daftar template + policy bindings | `05-workflows.png` | **PASS (kosong = sesuai backend)** | Halaman read-only, layout rapi: "0 templates registered", "No workflow templates", panel Workflow detail + section Policy bindings "No policy bindings". Tidak ada template/bindings terdaftar di plane. |
| 5 | Tab Providers: form Provision secret + daftar provider | `06-providers.png` (CP down), `08-providers-loaded.png` (setelah CP pulih sesaat) | **PASS** | Form Provision secret ada, input "Secret value" bertipe **password (ter-mask)**; panel "EXISTING (0): none yet" — **tidak ada nilai secret tampil** ✓. Daftar provider menampilkan nama/endpoint/capabilities saja (zai-local, `builtin://zai-local`), tanpa kolom secret. |
| 6 | Command bar via **Ctrl+K** | `07-command-bar.png` | **PASS** | Bar terbuka dengan input + daftar saran (Tasks/Providers/…/Settings, aksi "Buat task"). Escape menutup. |
| 7 | (Bonus) Status CP saat outage | `06-providers.png`, `09-cp-down-header.png` | **PASS (error-state ditangani baik)** | Saat `:3031` mati: pill header berubah **"Control plane down"**, halaman Providers menampilkan banner *"Cannot reach /api/providers — upstream_unreachable"* + tombol **Retry** — tidak ada crash UI / blank screen. |

## Temuan (masukan gelombang berikut) — jujur

1. **[KRITIS] Control plane `:3031` crash/flap selama sesi uji.** Timeline (WIB): 23:05–23:06 hidup (dispatch LLM sukses, schedule create/pause/delete sukses) → ~23:07 mati (connection refused, tidak ada listener) → 23:09 hidup sesaat (`/api/providers` 200) → 23:09:35+ mati lagi (pill UI "down", `/healthz` refused, tanpa listener). Log `logs/cp.log` hanya berisi baris "listening…" (restart tercatat 15:08 UTC), **tidak ada pesan crash/stacktrace** — perlu investigasi penyebab di gelombang berikut. UI :3000 sendiri stabil (200).
2. **[TINGGI] State provider hilang saat CP restart.** Sebelum outage: `GET /api/providers` → `count: 7` (p-echo dll.). Setelah CP pulih sesaat: `count: 1` (hanya `zai-local` builtin). Registry provider tampak in-memory / tidak persisten — daftar yang tadi terisi jadi kosong.
3. **[INFO] Kill-switch Scheduler dalam kondisi ON (checked)** sepanjang sesi (tidak diutak-atik). Schedule yang dibuat saat kill-switch ON tidak dieksekusi — perilaku ini perlu dicermati (apakah create seharusnya diblokir/diberi warning saat kill-switch ON).
4. **[INFO] Kosong yang sesuai backend (bukan bug UI):** 0 schedule, 0 workflow template, 0 policy bindings, 0 secret terprovision. Panel "State machine" di detail task menampilkan "No transitions recorded" walaupun events timeline berisi 6 event transisi — kemungkinan duplikasi/inconsistensi kecil antara panel state machine dan events timeline.
5. **[BAGUS]** Tidak ada nilai secret yang tampil di UI (input masked, daftar secret hanya nama). Detail task membocorkan nilai environment `FAKE_SECRET` pada task lama milik sistem (AT-09, terlihat di daftar task sebelum uji) — itu fixture pengujian, bukan secret nyata, tapi perlu kebersihan fixture.
6. **[BAGUS]** Error-state CP ditangani graceful (banner + Retry), polling last-dispatched berfungsi, konfirmasi 2-klik untuk delete schedule.

## Lingkungan saat uji

- UI: Next.js dev `:3000` — hidup sepanjang sesi.
- CP `:3031`: flap (lihat Temuan #1). **Tidak direstart oleh runner sesi ini.**
- Tidak ada perubahan kode UI/backend; hanya membuat 1 schedule test (sudah dihapus bersih) dan 1 task dispatch.

## Daftar file evidence

`01-home.png`, `02-dispatch.png`, `03-last-dispatched.png`, `04-schedules.png`, `04b-schedule-created.png`, `04c-schedule-paused.png`, `04d-schedules-after-cleanup.png`, `05-workflows.png`, `06-providers.png`, `07-command-bar.png`, `08-providers-loaded.png`, `09-cp-down-header.png` (semua di `docs/ui-evidence-60/`).
