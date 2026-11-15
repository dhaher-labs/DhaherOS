# R46 — Tech Writer: Audit Istilah docs/ (task 60w9-e)
2026-11-15 · Scope: RUNBOOK.md, AT_MAP.md, DEPENDENCY_INVENTORY.md · Edit hanya RUNBOOK.md (4 baris, makna utuh).

**Temuan audit (bukti file:line)**
1. control plane vs control-plane: prosa konsisten "control plane" (RUNBOOK:11,110,189,194,205,216,218; AT_MAP:26; DEP_INV:1,8,28); hyphen hanya di id paket `dhaheros-control-plane` (DEP_INV:25, verbatim — benar). Satu-satunya varian: H1 RUNBOOK:1 "Control Plane" kapital vs H1 DEP_INV:1 lowercase → DISERAHKAN (fix A).
2. DhaherOS: konsisten "DhaherOS" di 3 dokumen; nol match "Dhaher OS" (rg exit=1). "blackhornet" hanya sebagai jalur/layer legacy (`runtimes/blackhornet/seats.json` RUNBOOK:139; "runtime layer blackhornet" AT_MAP:30) — bukan penamaan produk, dibiarkan.
3. hang vs suspend: "suspend" nol match; keluarga "hang" konsisten (RUNBOOK:269 "curl hang"; AT_MAP:38 "tanpa hanging") + "stuck" untuk state, bukan sinonim → tidak perlu koreksi.
4. kill switch vs kill-switch: RUNBOOK campur (L112,131 "kill switch" vs L217,221 "kill-switch"); AT_MAP:16,33,34 konsisten "kill-switch"; path API `/api/scheduler/kill-switch` → kanon = "kill-switch" → DISERAHKAN (fix B,D).
5. Satuan durasi: "dtk" dominan (RUNBOOK:37,57,109,176,218) tapi L117 pakai "2s / 60s" → DISERAHKAN (fix C).

**Koreksi diterapkan di docs/RUNBOOK.md (4 baris, diff git)**
- L1: `DhaherOS Control Plane` → `DhaherOS control plane` (selaras DEP_INV:1 + prosa).
- L112: `**kill switch →` → `**kill-switch →` (kanon AT_MAP + endpoint).
- L117: `interval ≥ 2s uji / ≥60s produksi` → `interval ≥ 2 dtk uji / ≥ 60 dtk produksi`.
- L131: `kill switch \`enabled:false\`` → `kill-switch \`enabled:false\``.
Bukti: `git diff docs/RUNBOOK.md` = 4 insertions(+), 4 deletions(-); tidak ada perubahan makna/nilai/endpoint.

**Tidak dikoreksi (sengaja)**: "rekonsiliasi" RUNBOOK:92 (padanan ID sah utk reconcile); "curl hang"/"hanging" (istilah audit #3 konsisten); `dhaheros-control-plane`, `runtimes/blackhornet/` (identifier verbatim kode); "me-rm"/"iris aman" (gaya, bukan typo).

**Status**: ✅ selesai. Laporan ini ≤25 baris; tidak menyentuh PROGRESS/worklog/ROLE_MATRIX/EVIDENCE/verify_at.sh; tanpa push/fetch/cron.
