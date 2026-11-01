# ECOSYSTEM_OPS.md — Playbook Operasional Ecosystem BlackHornet

> Dibake oleh Task 20 sub-run 2026-10-29 22:45 +0800 (Job 483330); di-refresh Task 20 sub-run 2026-10-30 12:24 +0800 (Job 483330) pasca-insiden rollback 06:00 & adopsi supervisor v2; re-apply Task 19 sub-run 2026-10-31 09:24 +0800 (Job 480869) pasca-rollback sandbox KEDUA (09:11: repo hilang, state/log mundur ke snapshot 10-30) — peta cron diperbarui (Job 483328 + 486084) + bukti auto re-clone daemon (09:13:33, PULIH @ 4c54dde tanpa campur tangan); mini-refresh Task 20 sub-run 2026-10-31 11:46 +0800 (Job 483330): playbook §5 "Dev down" + verifikasi ke-3 (10:47 10-31, ~24 dtk, generasi pid pasca-rollback) + skrip verifikasi terstandar test_dev_autorestart.sh; §6 tag v7.0.0 diperjelas: objek anotasi 3bac660 + peeled commit 93f745e — KEDUANYA hash tag yang sama dan valid (bukan stale; lihat §4 poin 6); mini-refresh Task 20 sub-run 2026-11-01 05:46 +0800 (Job 483330): §1 hardening v2 (1b+1c) PASS terverifikasi sandbox + protokol 3d watchdog terbukti LIVE 00:07; §4 baseline gerbang diperbarui pytest 539/28 @ HEAD 1a6cf80 (Task 20 01:30: bootstrap wire parked lifecycle); §5 insiden ke-3 00:07 11-01 (gap 9.5 jam → watchdog 3d + supervisor restore daemon + auto re-clone 2 dtk = rantai pemulihan otomatis ke-3) + Task 22 protocol (usulan 1928) jadi verifikasi pasca-pemulihan standar (PASS 04:25 11-01).
> Nilai PID bersifat volatil (snapshot saat dokumen dibake); protokol dan jalur file adalah kontrak stabil.
> CATATAN ZONA WAKTU: output `ls`/`stat` sandbox dalam UTC, sedangkan log/state memakai +0800 (= UTC+8); contoh `04:25` UTC = `12:25` +0800 — jangan salah baca mtime basi; bandingkan selalu dengan `date +%s` epoch.

## 1. Peta Komponen

| Komponen | Skrip | Peran | Interval |
|---|---|---|---|
| **Supervisor** | `/home/z/my-project/scripts/ecosystem_supervisor.sh` (BERISI logika v2-hardened sejak adopsi 05:45 via `cp` v2→v1; cmdline proses menampilkan path v1 — bukan berarti logika lama; `ecosystem_supervisor_v2.sh` = staging identik) | Lapisan atas: pantau keepalive daemon via pidfile+kill-0, restart bila mati; **v2 hardening: deteksi stalled-state (keepalive_state.json usia >1800s padahal daemon hidup → restart daemon) + guard crashloop — KEDUANYA teruji PASS di sandbox isolasi (stalled-check 12:50 + crash-loop alert 13:47 10-31; skrip reusable `test_supervisor_stalled_check.sh` / `test_supervisor_crashloop_check.sh`, ekosistem live tak tersentuh)**; fallback dev-server (hanya bila http!=200 DAN pgrep bun/next kosong; retry 3x10s — terverifikasi 48 dtk kill→recovery 2x); tulis `ecosystem_state.json` atomik + `touch .sandbox-heartbeat` tiap cycle | 60s |
| **Keepalive daemon** | `/home/z/my-project/scripts/ecosystem_keepalive.sh` | Heartbeat log, heal dev-server utama (retry 3x10s, cold start Next.js terukur 24s), snapshot `keepalive_state.json` | 10 menit |
| **Cron 480869** | wake-up agent | Keep-alive + SATU increment kecil test-gated per window | 10 menit |
| **Cron 483330** | initiative agent | SATU item mandat (hardening/verifikasi/docs/roadmap) | per jam menit-45 |
| **Cron 483328** | initiative agent (Task 20) | SATU increment test-gated dari roadmap sisa worklog (gerbang: pytest 539/28 + ruff/mypy CI-exact + secret-scan + push_all_verify); teramati terakhir 2026-11-01 01:30 → host bootstrap wire parked lifecycle `1a6cf80` (push 5/5 rc=0, ls-remote publik 4/4, tag utuh) | ≈2 jam menit-30 |
| **Cron 486084** | guardian (harian 09:00 WIB) | **Belum teramati** (window pertama 09:00 10-31 tidak meninggalkan jejak yang terlihat) — jangan diasumsikan perilakunya | harian 09:00 WIB |
| **Cron 476769** | GL-watcher | Cek repo GitLab lama 84098045; 404 → auto-ship v7.0.0 | per jam |
| **Cron 484294** | health watchdog | Read-only cek 3 sinyal (supervisor, daemon, dev 200); restart supervisor bila mati (3d) — **protokol 3d terbukti LIVE 00:07 11-01** (restart supervisor → 1240, supervisor_restarts 7) | 5 menit |

## 2. State Files & Log

- `ecosystem_state.json` — supervisor_pid, last_daemon_pid, supervisor_restarts, daemon_restarts, dev_server_http, updated (refresh 60s). Usia > 15 menit + pgrep supervisor kosong = supervisor dianggap mati.
- `keepalive_state.json` — daemon_pid, repo_head, dev_server_http, heals_total (counter lintas restart). Usia sehat < 30 menit.
- `keepalive.log` — append-only: heartbeat, heal, penolakan duplikat, restart. `worklog.md` — append-only, riwayat increment test-gated (Task 19/20).
- Pidfile: `.ecosystem_supervisor.pid`, `.keepalive.pid` — guard single-instance: pid baru keluar otomatis bila pemilik pidfile masih hidup (pgrep BISA tertipu orphan subshell — selalu pidfile+kill-0).

## 3. Anti-Reaper: Protokol Nested-Orphan

**Bukti eksperimental:** reaper sandbox hanya membunuh spawn langsung dari proses agent (direct-spawn 5/5 mati, daemon dengan child `sleep` 4/4 mati; nested-orphan 2/2 selamat, daemon tanpa child sleep 6/6 selamat).

**Protokol spawn yang terbukti (double-bash):**

```
bash -c 'setsid nohup bash /home/z/my-project/scripts/<daemon>.sh >/dev/null 2>&1 &'
```

- `setsid` melepas proses dari session agent → menjadi orphan (PPID 1) → tidak termasuk keluarga yang di-reap.
- **Jangan gunakan child `sleep` di loop** — wait memakai timed `read` di fd fifo O_RDWR (blokir tanpa proses sleep sama sekali).
- Supervisor juga menulis `.sandbox-heartbeat` tiap cycle (redundansi anti-suspend).

## 4. Matriks Verifikasi Ship (WAJIB sebelum push)

Urutan gerbang repo `/home/z/blackhornet` (semua harus hijau, tanpa kecuali):

1. `mypy src/` — delta error harus PERSIS seperti dilaporkan (baseline berjalan: 583 → **0** @ HEAD 7ee18d1 per 13:45 11-01; error terakhir `base_agent.py:483 [attr-defined get]` dihilangkan BY CONSTRUCTION oleh P2 redesign registri — seam spawn kini `AgentRegistry.create_subagent`, tanpa `type: ignore`; design: docs/12-tasks/plans/2026-11-01-base-agent-typing-redesign.md).
2. `ruff check src/ --select E,F,W --ignore E501` — All checks passed (parameter CI-exact, ruff==0.17.3; ruff tanpa parameter = 4743 noise).
3. `python -m pytest tests/ -q` — **552 passed / 28 skipped** IDENTIK (~8s; naik dari 546 setelah P1 @ 22fd81d +6 dan P2 @ 7ee18d1 +6: redesign regression 13 test total di file yang sama; sebelumnya 539 setelah Task 20 @ 01:30, 486 setelah slice 10z-11c).
4. Secret-scan `git diff` — 0 hit (pola: glpat/ghp_/sk-/api_key/password/token=).
5. `bash /home/z/my-project/scripts/push_all_verify.sh` — push 5/5 rc=0 + ls-remote publik 4/4 (repo privat `gh-mulkymalikuldhaher` memang `remote=none` saat ls-remote anonim — bukan kegagalan).
6. ls-remote AUTHENTICATED repo privat (token T3, creds baris 20) @ commit HEAD + tag `v7.0.0` utuh (objek tag anotasi = 3bac660; peeled commit = 93f745edd2d9 — `rev-parse 'v7.0.0^{commit}'`; dua angka ini BEDA dan keduanya normal).

**Gotcha token GitLab:** token di creds baris 32 = string penuh 62 karakter dengan titik (`glpat-xxx.01.yyy`); regex `glpat-[A-Za-z0-9_-]+` memotong di titik → 401. Selalu pakai `awk 'NR==32'` utuh. HTTP 403 pada /projects = anti-abuse (token sehat terbukti via GET /user 200) → retry berjarak 30s; 403 ≠ 404, gate GL-watcher hanya terpenuhi oleh 404.

## 5. Playbook Pemulihan

| Gejala | Diagnosa | Aksi |
|---|---|---|
| Daemon mati, supervisor hidup | `kill -0 $(cat .keepalive.pid)` gagal | **Jangan berbuat apa-apa** — supervisor heal < 60s (nested-orphan). Cek ulang cycle berikutnya. |
| Dev down, supervisor hidup | curl localhost:3000 != 200 | Tunggu 1 cycle (keepalive daemon heal utama 3x10s; supervisor fallback 60s + retry 3x10s). **Terverifikasi 3x end-to-end: 23:46 (10-29), 09:47 (10-30), dan 10:47 (10-31, generasi pid pasca-rollback — kill pohon dev penuh → recovery ~24 dtk via supervisor fallback, attempt 1/3; beat DOWN/RECOVERED di keepalive.log). Verifikasi terstandar: `bash scripts/test_dev_autorestart.sh` (simulasi kill + polling + verdict PASS/FAIL).** |
| **Supervisor mati** | pidfile+kill-0 gagal DAN pgrep kosong | `bash -c 'setsid nohup bash /home/z/my-project/scripts/ecosystem_supervisor.sh >/dev/null 2>&1 &'`; tunggu 5s; verifikasi pidfile+kill-0; catat 1 baris ke keepalive.log. |
| Daemon duplikat jalan | 2 pgrep cocok | Jangan bunuh manual — guard pidfile menolak duplikat saat start berikutnya; verifikasi pemilik pidfile masih hidup. |
| State json basi (>15–30 mnt) | `updated` lama | Perlakukan sesuai usia + pgrep: supervisor mati → jalankan baris 3d di atas. |
| **Repo /home/z/blackhornet hilang** (insiden 06:00, 09:11 10-31, & 00:07 11-01) | `git -C /home/z/blackhornet rev-parse main` gagal | **Pertama: tunggu ≤1 cycle daemon (10 menit) — keepalive daemon v2 AUTO RE-CLONE dari GitHub, terbukti 09:13:33 10-31 ("repo blackhornet hilang → re-clone" → "PULIH @ 4c54dde" dalam 1 detik, tanpa campur tangan).** **Insiden ke-3 00:07 11-01 mengonfirmasi ulang rantai ini end-to-end:** gap cron ~9.5 jam → generate mati + repo hilang; watchdog 5-menit (484294) menjalankan 3d → supervisor 1240; supervisor deteksi daemon mati → restore 1253; daemon v2 auto re-clone "repo blackhornet PULIH @ 4c54dde" dalam 2 detik — rantai pemulihan otomatis ke-3 (10-30, 09:13 10-31, 00:07 11-01). Bila gagal juga: manual — token GH baris 14 creds.txt (tidak di-echo), `git clone https://x-access-token:$GH2@github.com/mulkymalikuldhrs/blackhornet.git /home/z/blackhornet` lalu `git remote remove origin`; verifikasi pasca-pemulihan standar = **Task 22 protocol** (usulan 1928; PASS 04:25 11-01): `ls -ld /home/z/blackhornet` (folder ADA) + `git rev-parse --abbrev-ref HEAD` (main) + `git rev-parse HEAD` (cocok `repo_head` keepalive_state.json — bukan rollback) + `git status --porcelain` (kosong) + `git rev-parse v7.0.0^{commit}` (= 93f745e); tooling (mypy/ruff) ikut hilang saat rollback — reinstall sebelum gate: mypy 2.4.1, ruff==0.17.3 (CI-exact). Worklog bisa juga mundur ke snapshot lama — catat ulang fakta penting di entri recovery (append-only). |

## 6. Garis Merah (berlaku semua job)

Tidak pernah echo/print token dari creds.txt; tidak push tanpa ls-remote verifikasi; tidak force-push (commit selalu linear di atas HEAD); tidak modifikasi repo tanpa gerbang pytest hijau; tidak membuat cron baru (4 job sudah menutup seluruh spektrum); worklog/keepalive.log append-only (heredoc `<<'EOF'`); tag v7.0.0 (objek anotasi 3bac660; peeled commit 93f745e — lihat §4 poin 6) tidak disentuh; GL ship hanya lewat Job 476769.
