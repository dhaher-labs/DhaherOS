# R50 — ID Docs Check: README/publikasi DhaherOS (task 60w10-d)
2026-11-15 · Scope: /home/z/my-project/DhaherOS/README.md + README_id.md · Edit hanya README_id.md (3 baris, ≤15 cap).

**Temuan audit (bukti)**
1. Fungsi hang run-59: TIDAK disebut di README.md maupun README_id.md (rg "hang|gateway|z-ai|suspend" README_id.md → hanya false-positive "changelog":95). Fitur terverifikasi di kode: state `hung` + SIGSTOP/SIGCONT (executor.ts:20-24,190-194), API `POST /api/tasks/:id/hang|resume` deny-by-default, AT-HG-01..04 PASS (PROGRESS item-49).
2. UI shell "Dhaher OS" (Herald OS, MIT © Luke The Dev, port 3000, command bar Ctrl/Cmd+K): juga absen dari kedua README; browser-verified run-59 (MAINTENANCE_LOG run-59).
3. Provider lokal + gateway: absen; terverifikasi zai_local.ts (z-ai-web-dev-sdk in-process, zero-egress, fail-clean ≤60 dtk) dan gateway.ts (:3032→:3031, token secrets server-side, rate-limit, audit) — AT-GW/AT-ZAI PASS (PROGRESS item-47/51).
4. Bagian yang perlu update: blok Status v8.0.0, tabel "Subsistem yang berfungsi", "Mulai cepat", "Dokumentasi".

**Update diterapkan di README_id.md (git diff: 3 insertions, 0 deletions)**
- L13 (baru): 1 baris status → fitur run-59/60 (shell UI + hang, gateway :3032, provider lokal).
- L30 (baru): baris tabel "**Gateway & provider lokal**" setelah Jeumpa Brain (LLM layer) — gaya konsisten, status "Nyata, teruji".
- L36 (baru): baris tabel "**UI shell "Dhaher OS" & fungsi hang**" setelah Dashboard/UI — gaya konsisten.
- Bahasa ID dicek jujur: deskripsi meniru kalimat kode (zero-egress, deny-by-default 409 ter-audit, akunting tanpa waktu hang); tidak ada klaim berlebihan.

**Sisa rekomendasi (tidak dieksekasi, di luar scope/edit-cap)**
- README_id.md:73 typo "vonet jujur per subsistem" (EN: verdict) → sarankan "penilaian jujur"; paritas: README.md punya baris "canonical plan docs/DhaherOS_Plan.md" yang hilang di README_id.md "Dokumentasi".
- README.md & README_zh.md belum berisi fitur yang sama (cap: hanya 1 README boleh diedit run ini).

**Status**: ✅ selesai. Laporan ≤20 baris; tanpa push/fetch, tanpa cron, tanpa echo token, tidak menyentuh /home/z/blackhornet, PROGRESS/worklog/ROLE_MATRIX/EVIDENCE utuh.
