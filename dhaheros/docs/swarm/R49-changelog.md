# R49 — Changelog Keeper (Task 60w10-c, 2026-11-15)

- docs/CHANGELOG.md DIBUAT (baru — verifikasi Glob `**/CHANGELOG*` = 0 sebelumnya).
- Entri [2026-11-15] format Keep a Changelog; 18 baris (batas 50); seksi Added/Fixed/Security.
- Added: run-59 UI Dhaher OS (adopsi Herald-OS MIT, rename) + fungsi hang (state `hung`, SIGSTOP/SIGCONT, API hang/resume, AT-HG-01..04 PASS, verify 79/79).
- Fixed: run-60a LLM end-to-end — bearer `YAO_BRIDGE_TOKEN` di bridge Yao, provider `glm-chat` (openai-compatible 127.0.0.1:3000), patch `got_auth` (`final_got_auth=true`, origin pinning utuh).
- Security: temuan swarm 40+ role — bind 0.0.0.0 :3031 tanpa auth (R01/R04/R11/R36), ACL bypass `?org=` tanpa subject (R04/R13/R42), worker_id injection HIGH (R37), secrets plaintext sqlite (R01/R36); + patch `requireOrgSubject` (403 subject_required + event acl_read_denied, src/entities.ts terverifikasi).
- Kepatuhan: hanya 2 file dibuat (CHANGELOG + laporan ini); PROGRESS/worklog/ROLE_MATRIX/EVIDENCE/verify_at tak disentuh; tanpa push/fetch/cron; token hanya disebut nama (nilai tidak di-echo); /home/z/blackhornet tidak disentuh.
- Next: owner review CHANGELOG; slice berikutnya kandidat: bind 127.0.0.1 + auth di :3031 (temuan R01).
