# R39 Sandbox Boundary Audit — task 60w8-c. Read-only; hanya laporan (tanpa edit kode).
## Status cepat
- Env child: AT-09 UTUH di 3 jalur utama — executor.ts:75-78, worker.ts:576, flow.ts:90-93 (env eksplisit {PATH,HOME} menggantikan, bukan merge) → token env parent TIDAK diwarisi child task; cwd=t.workspace (executor.ts:135, worker.ts:575, flow.ts:112) selalu di dalam WS_ROOT yang divalidasi index.ts:290-301.
## F-1 (HIGH) — Batas purely leksikal: symlink/realpath/TOCTOU tak dicek end-to-end (konfirmasi & perdalam R28 F-3)
- isInside = operasi string (paths.ts:34-37); grep seluruh src: NOL realpathSync/lstat/readlink.
- Perdalam: bukan hanya symlink DI DALAM workspace — ENTRY workspace sendiri bisa symlink: index.ts:299-301 existsSync+statSync mengikuti link, jadi `workspaces/esc → /etc` lolos, lalu cwd child = target luar (executor.ts:135).
- Diff scope bocor senyap: flow.ts:63-76 walk() tak menangani entry.isSymbolicLink() → file/direktori symlink di-SKIP dari snapshot/diff → exfil via symlink tak terlihat di bukti diff; guard report worker.ts:393-405 juga string-only. Residual ingest: knowledge.ts:93→:106 readFileSync mengikuti link.
## F-2 (HIGH) — commandPathViolations deny-heuristic, BUKAN allowlist; validasi hanya saat create
- paths.ts:44-73 hanya deny-path; whitelist ada utk runtime bin (adapters.ts:17-21) & capability (providers.ts:69), NOL utk command/path (konfirmasi R28).
- F-1 R28 terkonfirmasi presisi: paths.ts:67-68 join(ws,"$HOME/../e.txt") → "/ws/e.txt" dianggap inside; runtime HOME=workspace (executor.ts:77) → `$HOME/../x` menulis di ROOT (luar).
- Perdalam: jalur eksekusi ulang TIDAK re-validate — worker claim menjalankan t.command tanpa commandPathViolations (worker.ts:559-580) dan retry cukup transisi planned (index.ts:469-513); egress network tanpa metachar `$()`/pipe tetap lolos (R28 F-2 berlaku, paths.ts:44-73).
## F-3 (MED) — Satu celah env: probe adapter mewarisi env penuh control plane
- adapters.ts:35 Bun.spawnSync([bin,"--version"]) TANPA opsi env → default Bun = inherit env parent (potensi token di child). Exposure rendah (bin whitelist tetap, tanpa input user, output --version saja), tapi melanggar prinsip AT-09 "child env bersih" dan tak ada cwd eksplisit. Perbaikan 1-baris: env:{PATH,HOME} seperti executor.ts:77.
## Kesimpulan & next
- 3 celah teratas: F-1 symlink/TOCTOU leksikal (HIGH), F-2 heuristic-deny + no re-validate (HIGH), F-3 spawnSync inherit env (MED). Direkomendasikan: realpath check workspace/knowledge/artifacts saat create+pre-spawn, allowlist command (metachar deny + re-validate di worker/retry), env eksplisit di adapters.ts. Perbaikan OPEN — di luar batas tugas ini (read-only).
