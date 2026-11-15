# R37 Vuln Scanner — task 60w8-a (DhaherOS src/). Read-only; tanpa edit kode.
## 1) HIGH — exec tanpa escaping: worker_id diinterpolasi ke script shell
- worker.ts:571 `export DHOS_WORKER_ID='${workerId}'` — workerId dari API body (worker.ts:146, hanya trim, tanpa charset). Kutip tunggal (`x';cmd;'`) → breakout script `task_command.sh` yang di-run `/bin/sh` (:574) = injeksi baris shell di luar command task. Fix: validasi `^[A-Za-z0-9._-]{1,128}$` saat claim + escape kutip (`'`→`'\'''`) sebelum write script.
## 2) HIGH (by-design, mitigasi parsial) — command mentah → /bin/sh
- executor.ts:129-134, flow.ts:104-111, worker.ts:569-576: `t.command`/`step.command` ditulis mentah ke script lalu `/bin/sh`. Guard = deny-path heuristic saja (paths.ts:44-73); R28 F-1 ($HOME ekspansi), F-2 (`|`/`$()` egress), F-3 (symlink) masih OPEN. Fix: allowlist biner/metachar + realpath check workspace.
## 3) MEDIUM — decodeURIComponent tanpa try (temuan R28: 500) — masih ada
- index.ts:598,602,609,615,628,640,652,657,660,686,732,738,811,817,875,919,943,1001,1070 (~19 call site). URL `%` malformed → URIError → Bun.serve catch-all 500 (index.ts:1104-1108) + leak `detail:String(e)`. Fix: helper `safeDecode(s)` try/catch → 400, ganti semua call site; hapus detail di body 500.
## 4) LOW/MEDIUM — TOCTOU fs (check→use, tanpa openat/nofollow)
- knowledge.ts:102→106 (existsSync/statSync→readFileSync; symlink swap → baca luar KNOWLEDGE_ROOT; residual R28).
- index.ts:299-301 + scheduler.ts:74-76 → executor.ts:134-135 (workspace dicek lalu dipakai sbg cwd spawn; swap symlink → exec luar WS_ROOT).
- executor.ts:201-206, flow.ts:38-39, index.ts:105-123 (pidFile) — window kecil, lokal. Fix: `open(...,O_NOFOLLOW|O_EXCL)`/realpath saat use, bukan hanya saat check.
## 5) PASS — eval / child_process luas / prototype pollution / regex DoS
- eval/Function: tidak ada (db.exec hanya DDL statis; grep nol hit).
- child_process: tidak diimpor; Bun.spawn argv-array (executor.ts:134, worker.ts:574, flow.ts:111), spawnSync [bin,--version] (adapters.ts:35) — risiko tercakup butir #1-2.
- Prototype pollution: tidak ada deep-merge/Object.assign dari body; field diakses per-kunci dgn typeof check (workflow.ts:237-241, entities.ts) → PASS.
- Regex DoS: tidak ada nested quantifier ambigu. paths.ts:52 linear (kelas char disjoint dgn `/`); paths.ts:60 alternasi overlap aman (replace tanpa trailing anchor); SECRET_PATTERNS (knowledge.ts:54-61) linear. Watch: `text.match` (knowledge.ts:109) pada file besar tetap O(n).
## Kesimpulan
Tertinggi: worker_id quote-injection (HIGH, fix validasi+escape); decode 500 (MEDIUM, helper safeDecode); TOCTOU 3 lokasi (LOW/MED, nofollow). Eval/merge/ReDoS bersih.
