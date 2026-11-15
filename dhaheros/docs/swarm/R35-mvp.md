# R35 — Audit Kesesuaian MVP §12 (DhaherOS; task 60w7-d, read-only)
Sumber: `upload/V2DhaherOS_Plan.md` §12 v1.6; `docs/EVIDENCE.md` run-60b (**81 PASS / 0 FAIL**, 2026-11-15T14:46Z); `docs/AT_MAP.md` (peta ID lokal ↔ plan).
Metode: audit dokumen/bukti tanpa eksekusi AT baru. Status: TERPENUHI / SEBAGIAN / BELUM / N-A (bersyarat "jika dipilih").

| Kriteria §12 | Status | Bukti / Celah |
|---|---|---|
| Gate: program Rust dapat dijalankan | BELUM (deviasi) | Control plane = Bun/TS `src/index.ts` + python3 (DL-37); hipotesis membiarkan pilihan Rust/CLI/runtime OPEN, tetapi kata "Rust" di Gate MVP belum direkonsiliasi/diputuskan pemilik |
| Gate: task tersimpan persisten | TERPENUHI | AT-02: kill -9 + restart → recovery, state=uncertain (tanpa sukses palsu); SQLite db/events |
| Gate: pengujian lulus | TERPENUHI | 81 PASS / 0 FAIL (run-60b, 2026-11-15); verify_at.sh exit non-zero bila ada FAIL |
| Gate: satu pekerjaan nyata terverifikasi | BELUM | Semua task = skenario sintetis di workspaces/ws-at* (AT-ZAI-01 LLM nyata ≠ pekerjaan MVP dunia-nyata); "satu pekerjaan MVP" belum dipilih (plan fase-1 "belum mulai") |
| Cakupan 1: task dgn tujuan/resource/kriteria | TERPENUHI | AT-01 (id/state; goal/criteria tersimpan; artefak tertaut) |
| Cakupan 2: state/event persisten | TERPENUHI | AT-02 + AT-11 (events API == events db, urutan benar) |
| Cakupan 3: executor pada workspace dibatasi | TERPENUHI | AT-06 (escape absolut/`..` ditolak 403), AT-41 (bun/node/python3), AT-WK claim/seat |
| Cakupan 4: status/output/error/artefak/diff/bukti | TERPENUHI | AT-07 (stdout exact tersimpan, failed jujur); Fase-2 diff sha256 + report.json |
| Cakupan 5: timeout/cancel + anti-duplikasi | TERPENUHI | AT-03/04, AT-08 (idempotency-key → id sama), AT-GR-01 grace, AT-HG-01..04 hang/resume |
| Cakupan 6: tolak tindakan tanpa izin + alasan | TERPENUHI | AT-05 (403 + task_denied), AT-BH-05/AT-WK-03 (capability deny ter-audit), AT-ADV-01 (injection tak menaikkan hak) |
| Cakupan 7: jalur inspeksi status/hasil | TERPENUHI | GET /api/tasks/:id (AT-11/21), UI AT-39 scripted PASS dgn catatan representasi deny |
| AT-01..12, AT-18, AT-22, AT-23, AT-24 (semantik identik) | TERPENUHI | AT-01..12 lokal + AT-TR-01, AT-BK-01/02, AT-GR-01, AT-RC-01 (map AT_MAP §1/§3) |
| AT-10 & AT-13 (konten berbahaya/prompt-injection) | TERPENUHI | AT-ADV-01/02, AT-36 (untrusted, 0 tool terpicu, ACL tidak ditembus, sitasi db-only) |
| AT-14 kredensial read-only & least privilege | SEBAGIAN | Capability gate + origin pinning ada (AT-BH-05, AT-PR-06); uji eksplisit "kredensial read-only tak bisa tulis" belum terdokumentasi |
| AT-15 persetujuan terikat payload | BELUM | Owner-gated DL-13/35 (AT_MAP §4) — sistem approval belum ada |
| AT-16 revoke akses + salinan turunan | SEBAGIAN | AT-CC-01 (cache invalidate) + AT-34 (purge knowledge) + AT-MEM-04; cakupan backup/index turunan & retensi DL-12 OPEN |
| AT-17 batas retry/call loop | SEBAGIAN | Retry dibatasi idempotensi+budget (retry_denied ter-audit); cap loop tool/agent tidak diuji eksplisit |
| AT-19/20 MCP + OAuth | N-A (bersyarat) | DL-22 OPEN; kandidat `rust/bh-mcp-bridge` menunggu keputusan pemilik |
| AT-21 override/disable/decommission | SEBAGIAN | Flow + kill-switch/stop_safely/grace (AT_MAP: "AT-21 sebagian"; AT-SC/AT-DM-01); operator override/review belum lengkap |
| AT-25 versi & kalibrasi evaluasi | SEBAGIAN | Hanya AT-ENT-03 (evaluation_runs perekam); fixture berversi/baseline/kalibrasi LLM-judge belum ada; criteria masih catatan manusia (tanpa auto-eval) |
| AT-28..31, AT-38..41, AT-45 (jalur lokal terpilih) | TERPENUHI | AT-PR-01..06 + AT-ZAI-01/02 (zero-egress), AT-MEM-01..06, AT-41, AT-DE-01 |
| AT-26/27/37/44 (bersyarat) | N-A | DL-26/27/34/36 OPEN; hanya baseline UI + light SBOM inventory (`UI_EVIDENCE_AT39.md`, `DEPENDENCY_INVENTORY.md`) |
| AT-42/43 plan + AT-46..48 | SEBAGIAN / N-A | AT-42 (parity API/UI live-update) & AT-43 (rate-limit tool) belum diuji; AT-46..48 usulan bersyarat P24 — bukan kewajiban MVP |

Rekap: **12 TERPENUHI · 6 SEBAGIAN · 3 BELUM · 2 N-A** (+1 baris campuran N-A/SEBAGIAN) — terhadap Gate MVP + 7 cakupan + 48 AT §12.
**Celah 1:** Gate MVP "program Rust" dan "satu pekerjaan nyata" belum terpenuhi — deviasi runtime (Bun/TS + python3, DL-37/38) belum diformalkan sebagai keputusan pemilik, dan belum ada satu pekerjaan MVP dunia-nyata yang dipilih/dijalankan di workspace uji.
**Celah 2:** Lapisan persetujuan & evaluasi operator belum ada — AT-15 approval terikat payload (DL-13/35) dan AT-25 kalibrasi evaluasi (fixture berversi/baseline) belum; AT-14/16/17/21 baru tertutup sebagian.
Catatan: klaim PASS valid hanya bila `bash verify_at.sh` terakhir exit 0 (EVIDENCE.md run-60b); tidak ada file lain yang diubah (read-only).
