# SELF_IMPROVEMENT.md — Mesin Perbaikan-Dirinya DhaherOS

> Dibuat run-60d 2026-11-15 21:24 WIB (task 60-d sub-run). Mandat pemilik 2026-11-15:
> "professional-ready, stable daily, self-improving" — status saat mandat: *belum siap
> stable use setiap hari dan belum self improving*. Dokumen ini adalah mesinnya:
> setiap insiden masuk LEDGER, diproses PROTOKOL, melahirkan perbaikan di TOP-10 CELAH,
> dan dipitung kesiapan oleh DEFINITION OF READY. Aturan bukti: **hanya data nyata dari
> log/catatan** — dilarang menulis angka rekaan; setiap baris menyertakan sumber.

---

## (a) LEDGER INSIDEN

Tabel: `ts | gejala | akar | perbaikan | verifikasi | pelajaran`. Sumber nyata:
`/home/z/my-project/keepalive.log`, `/home/z/my-project/dev.log`,
`/home/z/my-project/ecosystem_state.json`, `/home/z/my-project/keepalive_state.json`,
`/home/z/my-project/worklog.md`, `PROGRESS.md`, `.dhaheros-presence.json`,
`tools/tailscale/FINGERPRINT.txt`, `dhaheros/logs/daemon-cp.log`, `dhaheros/ops/daemon_health.log`.

| # | ts (WIB) | Gejala (kutipan bukti) | Akar | Perbaikan | Verifikasi | Pelajaran |
|---|----------|------------------------|------|-----------|------------|-----------|
| L1 | 2026-11-09 19:38 UTC | Cron auto-commit induk berhenti total ("cron auto-commit induk berhenti sejak 19:38 UTC 2026-11-09" — worklog run-3250); tak terdeteksi berhari-hari | Cron platform mati/berhenti tanpa alarm; tidak ada watchdog utk cron itu sendiri | Digantikan git-guard-1h (Task 54+55, mitigasi G-GIT2) | git-guard terverifikasi masih ada pada audit cron 2026-11-15 (run_count tercatat) | Pencatat otomatis juga perlu diawasi; "yang mencatat" bukan pengecualian dari monitoring |
| L2 | 2026-11-10 12:43+08 (≈11:43 WIB) | Recycle sandbox: "supervisor 1472 + daemon 1487 stabil s.d. mati massal 12:43+08"; 31 entri eval (02:48–10:33 WIB) + MAINTENANCE_LOG hilang; PROGRESS/worklog rollback (catatan REKONSTRUKSI run-32 di PROGRESS.md) | Sandbox di-re-provision; semua proses+file non-persisten hilang | Rekonstruksi manual run-32 (timestamp EVIDENCE asli tak tersimpan) | Entri rekonstruksi ditandai eksplisit "direkonstruksi" | Recycle = kejadian rutin; artefak penting (bukti/ledger) harus ada salinan yang selamat |
| L3 | 2026-11-11 ≈06:20–11:50 WIB | G-GIT2: `.git` hilang (ke-2 kalinya) → "commit lokal terblokir G-GIT2" pada ≥10 siklus maintenance berturut (run-2320…run-3250, worklog) | Recycle menghapus `.git` dhaheros; tidak ada restore otomatis | Re-init `.git` + 4 commit pertama di run-3350 (2205ef9/a088e5e/d72f384/19e7bbc) | Siklus maintenance berikutnya kembali "commit lokal" tanpa blokir (run-3400+) | `.git` adalah state produksi, bukan meta-data; wajib masuk daftar restore pasca-recycle |
| L4 | 2026-11-11 11:44 WIB | "supervisor 1472 mati → restart pid 1283 (11:44 WIB)" (worklog run-3250) — supervisor mati diam-diam | Supervisor tidak punya pengawas eksternal; mati tanpa beat terakhir | Supervisor di-restart manual; hardening v2 (stalled+crashloop) sudah ada tapi tak mencegah mati prosesnya sendiri | pidfile baru diambil alih otomatis saat ditemukan basi (pola 2026-11-15 22:09+08) | Single watchdog tanpa watchdog = titik gagal tunggu; butuh heartbeat eksternal + alert |
| L5 | 2026-11-11 20:23 WIB | Tailscale state hilang pasca recycle: "binari+wrapper+FINGERPRINT hilang pasca recycle; reinstall 1.104.6 …; IP berubah 100.118.62.94 → 100.86.255.48" (presence reinstall_note; worklog 58-b) | Recycle; statedir tidak persisten; FINGERPRINT tersimpan di luar repo | Task 58-b ts-restore: reinstall + re-auth via authkey in-memory | "dhos-tailscale re-auth … up OK"; socks5 probe 200 (worklog 58-b) | FINGERPRINT/presence harus hidup DI REPO (inilah alasan berkas itu kini ada di `dhaheros/`) |
| L6 | 2026-11-12 00:08 WIB | Recycle/re-provision kedua: node baru "dhaheros-sandbox-1", IP → 100.94.96.22; FINGERPRINT.txt 58-a menemukan binari "baru saja di-recreate" TIDAK ADA (exit 127, discrepancy jujur tercatat) | Informasi "sudah di-recreate" tidak diverifikasi; recycle menghapus lagi | Dokumentasi jujur + live update 58-a/58-b (IP 100.94.96.22 → 100.119.40.62) | `tailscale version` live terverifikasi pada file 2026-11-12 | Verifikasi langsung (jangan percaya klaim); IP berubah tiap recycle → jangan hardcode IP |
| L7 | 2026-11-15 21:09 WIB | Recycle terbaru (node kini dhaheros-sandbox-2): "supervisor: pidfile basi (pid 1285 mati/bukan supervisor) -> ambil alih", "keepalive: pidfile basi (pid 1300 …)", "keepalive daemon MATI -> direstart supervisor (pid baru 1590, restart #56)" (keepalive.log 22:09:54 +0800); kumulatif ecosystem_state.json: supervisor_restarts=62, daemon_restarts=56 | Recycle mematikan semua proses; pidfile basi; recovery manual oleh owner ("manual restart supervisor 2026-11-15 21:09 WIB", keepalive.log) | Ambil alih pidfile otomatis (guard cmdline) + restart owner; ledger ini dibuat | dev-server OK (http 200) 22:09:55 +0800; state file ter-update | Recovery otomatis bekerja setelah proses hidup; fasa "bangun setelah recycle" masih butuh tangan manusia |
| L8 | 2026-11-15 21:09–21:20 WIB | Loop gagal permanen keepalive: "repo blackhornet hilang -> re-clone dari GitHub" + "re-clone blackhornet GAGAL (network/auth)" 2 siklus berturut (22:09:54 & 22:19:55 +0800, keepalive.log); keepalive_state.json: `repo_head: "unknown"` | Re-clone dijalankan setiap cycle tanpa backoff; network/auth pasca-recycle belum pulih; blackhornet sudah tidak relevan (pivot DhaherOS) | (run ini) dicatat sbg celah #5; perbaikan backoff/off-switch → TOP-10 | Frekuensi terukur: 2/2 cycle gagal dalam 10 menit window | Retry tanpa backoff + tanpa alarm = noise yang menutupi sinyal lain |
| L9 | 2026-11-15 ≈21:14 WIB | Temuan wave0 Task 60 (PROGRESS.md): ":3031+:3032 MATI (supervisor hanya jaga :3000)" | `scripts/ecosystem_supervisor.sh` hanya mengawasi keepalive daemon, dev-server :3000, tailscaled, tailscale auth — TIDAK ada :3031/:3032 | Control plane+gateway distart ulang; dijaga daemon baru `ops/start_daemon.sh` (pid 2509, interval 30s; logs/daemon-cp.log 14:18:30Z) | daemon_health.log beat code=200 berulang; :3031 probe 200 (3x) pukul 21:24 WIB | Coverage supervisor ≠ kebutuhan sistem; komponen baru wajib didaftarkan ke pengawas |
| L10 | 2026-11-15 21:21–21:22 WIB | :3031 beat 200 (14:20:01Z) → FAIL 1/3 (14:21:31Z) → FAIL 3/3 → "RESTART control plane (health gagal 3x berturut)" → "control plane start (pid 4187)" → "RESTART selesai (health OK setelah 1s)" (ops/daemon_health.log). `logs/daemon-cp.log` TIDAK punya satu baris error pun — mati diam-diam | Penyebab kematian :3031 tak tercatat (log CP hanya 2 baris startup; crash tanpa jejak) | Restart otomatis oleh daemon supervisor (bekerja); root-cause hunt menunggu log yang lebih informatif | :3031 /api/events 200 tiga kali berturut 21:24 WIB | Auto-heal sudah hidup, tapi "mati diam-diam" tanpa jejak = celah observabilitas (celah #3/#9) |
| L11 | 2026-11-15 21:19± WIB | dev.log: `POST /api/openai/v1/chat/completions 503 in 127ms` — jalur LLM via gateway mengembalikan 503 (mandat wave0 "gateway+LLM fix") | Provider/upstream LLM belum siap (DL-34 egress remote OPEN menunggu keputusan pemilik); gateway baru hidup 21:18 WIB | Dalam lingkup wave0 lain (bukan run ini); dicatat sbg celah #6 | Reproduksi: satu kemunculan di dev.log saat penulisan; uji ulang setelah provisioning token/provider | Fitur "pintar" (LLM) selalu jadi korban pertama ketika fondasi tidak stabil — urutan perbaikan: fondasi dulu |

### Rekap frekuensi (angka nyata, sumber di kolom)

- **Sandbox recycle**: ≥4 kejadian tercatat dalam 6 hari (2026-11-10 12:43+08; 2026-11-11 G-GIT2+ts-state; 2026-11-12 00:08 WIB; 2026-11-15 21:09 WIB) — penyebab #1 hampir semua insiden lain.
- **Supervisor restart kumulatif**: 62 (ecosystem_state.json 2026-11-15 22:19:58 +0800); **daemon restart kumulatif**: 56 — mayoritas dipicu recycle/pidfile basi.
- **keepalive.log window 10 menit pasca-recycle (2026-11-15)**: re-clone blackhornet GAGAL 2× dalam 2 cycle (100% fail), pidfile basi 2×, tailscaled DOWN 1×, daemon MATI 1× (restart #56), manual restart owner 1×, re-auth NeedsLogin 1×.
- **G-GIT2**: ≥10 siklus maintenance terblokir commit (worklog run-2320…run-3250); `.git` hilang 2×.
- **dev.log**: 1× `503` LLM chat; error EADDRINUSE hanya historis startup (tidak berulang).
- **:3031**: ≥1 kematian diam-diam + restart otomatis dalam 4 menit pertama hidupnya (21:18→21:22 WIB).

---

## (b) PROTOKOL DETEKSI → PERBAIKAN → VERIFIKASI → PEMBELAJARAN

Prinsip: **deteksi otomatis dulu, perbaikan terukur, verifikasi wajib, pelajaran masuk ledger.** Tidak ada perbaikan tanpa baris LEDGER; tidak ada LEDGER tanpa sumber.

### B1. Siapa mendeteksi apa (matriks deteksi)

| Detektor | Apa yang diawasi | Threshold | Ke mana dicatat |
|---|---|---|---|
| `ecosystem_supervisor.sh` (cycle 60s) | keepalive daemon hidup; stalled (state >1800s); dev :3000; tailscaled proses; tailscale auth (tiap ~10 mnt, re-check 5s anti-flap) | mati 1 cycle → restart; stalled >1800s → restart; crash-loop ≥3 restart/<900s → ALERT | `keepalive.log` (beat) + `ecosystem_state.json` (counter) |
| `ops/start_daemon.sh` daemon (cycle 30s) | :3031 health `/api/events?limit=1`; kill-switch `.daemon.stop` | gagal 3× berturut → RESTART; log RESTART | `ops/daemon_health.log` + `logs/daemon-cp.log` |
| `verify_at.sh` (cron verify-5m / manual) | AT hijau (79 AT, termasuk AT-DM-01 & AT-DE-01 health-degraded) | 1 FAIL → exit non-zero | `docs/EVIDENCE.md` + `docs/AT_MAP.md` |
| `git-guard-1h` (cron) | repo bersih, commit tercatat, G-GIT2 deteksi | HEAD basi/tree kotor >1 jam → catat | `PROGRESS.md`/`MAINTENANCE_LOG.md` |
| **Baru (run-60d): pemilik-pemantau via DoR** | freshness FINGERPRINT/presence (<24 jam), re-clone loop, 503 LLM, kematian diam-diam (log tanpa error tapi ada RESTART) | DoR §(d) | `docs/SELF_IMPROVEMENT.md` LEDGER |
| **Usulan (celah #10): DoR-checker read-only** | gabungan semua di atas jadi satu angka "siap harian" | tiap git-guard cycle | append `MAINTENANCE_LOG.md` |

### B2. Protokol 4 langkah (wajib untuk setiap insiden)

1. **DETEKSI** — detektor mana yang melihat, kapan, sinyal apa (kutip baris log verbatim).
   - Hard rule: kutip dulu, tafsir kemudian. Timestamp dicatat **WIB** (lihat celah #9).
2. **PERBAIKAN** — aksi paling kecil yang reversibel; stop-safely dulu bila menyentuh :3031 (`ops/stop_safely.sh`); dilarang menyentuh `blackhornet/` & secret tanpa mandat.
   - Klasifikasi: [A] otomatis (detektor yang ada), [B] script/ops baru, [C] butuh mandat pemilik → tandai **owner-gated**.
3. **VERIFIKASI** — bukti pasca-aksi: probe port 200, beat log, AT terkait PASS, counter naik di state json. Tanpa verifikasi = status "PERBAIKAN-BELUM-DIBUKTIKAN" di ledger.
4. **PEMBELAJARAN** — tambah baris LEDGER (bagian a) + bila pola berulang ≥2× → promosikan jadi item TOP-10 CELAH baru/update; bila perbaikan menemukan celah sistemik → catat di PROGRESS.md board.

### B3. Threshold eskalasi

- Retry gagal ≥3× berturut (mis. re-clone) → **STOP retry + ALERT** (jangan noise; celah #5).
- RESTART ≥3×/15 menit komponen yang sama → crash-loop ALERT (sudah ada utk keepalive; perluas ke :3031).
- FINGERPRINT/presence usia >24 jam → temuan DoR, layanan dianggap "identitas tidak terverifikasi".
- Kematian diam-diam (RESTART ada, error log nihil) ≥2×/hari → naik prioritas root-cause (celah #3).

---

## (c) TOP-10 CELAH STABILITAS (urut dampak, bukti nyata + fix konkret)

1. **Sandbox recycle menghapus semua state non-persisten** (proses, `.git`, FINGERPRINT, tailscale state, log) — 4 kejadian tercatat (L2, L3, L5, L7). Dampak: semua insiden lain adalah turunannya.
   *Fix*: boot-restore idempoten yang dijalankan detektor pertama pasca-recycle: (i) verifikasi/restore `.git` dari `backups/` atau fresh-init + fetch lokal; (ii) regenerasi FINGERPRINT/presence dari `tailscale status`; (iii) start berurutan :3031→:3032→:3000; (iv) baris LEDGER otomatis "recycle terdeteksi". Kebijakan area persisten sandbox → **owner-gated**.
2. **Coverage pengawasan tidak menyeluruh: :3031/:3032 di luar ecosystem supervisor** (L9; wave0: "supervisor hanya jaga :3000"). Kini :3031 dijaga daemon `ops/start_daemon.sh` — tapi :3032 gateway hanya jalan (tidak ada health-restart khusus), dan daemon itu sendiri tak ter-supervise.
   *Fix*: tambahkan ke cycle ecosystem supervisor: cek `/gateway/health` (:3032) + pidfile daemon ops; restart terukur via `start_daemon.sh` (idempoten). Menyentuh supervisor → **owner-gated** (dilarang diedit run ini).
3. **Watchdog/komponen mati diam-diam tanpa jejak** — supervisor 1472 mati (L4), pidfile basi 1285/1300 (L7), :3031 mati tanpa satu baris error (L10).
   *Fix*: (i) heartbeat eksternal read-only (cron platform) yang ALERT ke owner bila beat hilang >3 interval; (ii) CP: log sinyal fatal (SIGHUP/SIGTERM/OOM) + `dmesg`-check saat restart; (iii) baris "RESTART tanpa penyebab tercatat" diwajibkan masuk LEDGER. Cron baru dilarang dibuat run ini → **owner-gated**.
4. **Identitas node (IP/hostname) berubah tiap recycle** — 5 IP tercatat sejak 2026-11-11 (FINGERPRINT riwayat); klien/pemilik menyambung ke IP lama gagal.
   *Fix*: gunakan DNS name `dhaheros-sandbox-2.tail429060.ts.net.` sebagai alamat rujukan; FINGERPRINT+presence kini di repo (dibuat run-60d) dan wajib di-refresh oleh siklus tailscale-10m; freshness >24 jam = temuan DoR.
5. **Loop retry tanpa akhir + tanpa alarm: re-clone blackhornet gagal setiap cycle** (L8: 2/2 gagal; `repo_head: "unknown"`).
   *Fix*: backoff eksponensial + off-setelah-3-fail + satu baris ALERT (bukan spam); evaluasi apakah blackhornet masih payload sah pasca-pivot → **owner-gated** (keputusan payload).
6. **Jalur LLM 503** (L11; mandat "gateway+LLM fix"): gateway hidup tapi chat `POST /api/openai/v1/chat/completions` → 503.
   *Fix*: provisioning `gateway_token` via `/api/secrets` (pola AT-GW-01), health probe provider, retry/degrade terukur, egress remote nyata → **owner-gated** (DL-34 OPEN).
7. **`.env` TER-TRACK di git** meski `.gitignore` berisi `.env*` (`git ls-files .env` → tracked; berstatus M) — risiko secret masuk riwayat repo ber-5-remote.
   *Fix*: `git rm --cached .env` + `git update-index --skip-worktree` bila perlu → **owner-gated** (mengubah tracking; run ini hanya meng-unstage dari commitnya).
8. **Pencatatan otomatis rapuh**: cron auto-commit induk mati 2026-11-09 (L1) dan tak ada alarm berhari-hari; ledger bukti (EVIDENCE/MAINTENANCE_LOG) ikut hilang saat recycle (L2).
   *Fix*: git-guard-1h memverifikasi keberadaan cron pencatat + salinan `docs/EVIDENCE.md`/`SELF_IMPROVEMENT.md` ke `backups/` tiap siklus; cron baru → **owner-gated**.
9. **Observabilitas terfragmentasi & zona waktu campur** (+0800 / UTC / WIB dalam satu log; keepalive.log cuma 14 baris → riwayat terpotong tiap recycle).
   *Fix*: standarisasi timestamp **WIB** untuk semua beat baru; arsip log harian ke `dhaheros/logs/archive-YYYY-MM-DD.log` (append, tidak overwrite) oleh git-guard; rotasi disertai LEDGER baris.
10. **Belum ada angka tunggal "siap dipakai harian"** — kesehatan tersebar di 5+ file state/log; pemilik tak bisa bertanya "hari ini siap?" dan dapat jawaban satu kata.
    *Fix*: DoR-checker read-only (bash, tanpa restart): gabungkan probe 3 port, AT terakhir, freshness presence, ledger freshness, error dev.log → satu status READY/BLOCKED + alasan; jalankan tiap git-guard cycle; hasil append MAINTENANCE_LOG (skrip baru boleh dibuat run berikutnya; run ini mendefinisikan checklist di §d).

---

## (d) DEFINITION OF READY — daily stable use (checklist terukur)

Status: **BELUM READY** (audit run-60d). Checklist berikut adalah definisi objektif "siap dipakai harian"; DoR-checker (celah #10) akan menghitung ini otomatis.

- [ ] **Uptime 3 port**: :3000, :3031, :3032 semuanya `200` berturut-turut **≥24 jam** — bukti `ops/daemon_health.log` (beat 200 tanpa baris RESTART ≥24h) + `ecosystem_state.json` `dev_server_http=200`. Baseline saat ini: RESTART :3031 terjadi <10 menit setelah boot (L10).
- [ ] **Restart otomatis teruji & terbukti**: AT-DM-01 (start_daemon→beat→stop) dan skenario crash-loop/stalled supervisor PASS pada eksekusi verify ≤24 jam terakhir; ≤2 restart tak-terjadwal per 24 jam per komponen.
- [ ] **AT hijau**: `bash verify_at.sh` exit 0, semua AT PASS (baseline tercatat 79 AT, run-59), dijalankan ≤24 jam terakhir, bullet EVIDENCE ter-update.
- [ ] **Wiring penuh UI→gateway→CP→executor**: minimal 1 task end-to-end `succeeded` dalam 24 jam dengan event trace lengkap (pola AT-21) DAN 1 chat LLM `200` via gateway (bukan 503 — L11).
- [ ] **Gateway auth teruji**: token valid → 200; tanpa/salah token → 401 + `gateway_denied` (pola AT-GW-02); rate-limit 429 teruji (AT-GW-03).
- [ ] **Repo sehat**: HEAD ter-commit & tree bersih (commit ≤6 jam), git-guard lulus, **G-GIT2 absen** (`.git` ada, `git status` jalan), `.env` tidak ter-track (celah #7 → **owner-gated**).
- [ ] **Identitas fresh**: `FINGERPRINT.txt` + `presence/presence.json` usia **<24 jam**, tailscale self-line online (baris-1 tanpa `offline`/`NeedsLogin`), IP = IP tercantum.
- [ ] **Ledger hidup**: setiap insiden 24 jam terakhir punya baris LEDGER (±link bukti); 0 insiden dengan status "PERBAIKAN-BELUM-DIBUKTIKAN" >1 siklus.
- [ ] **Log bersih**: 0 error non-transien berulang di `dev.log` (threshold: 0 kemunculan error yang sama >2× per 1000 baris; EADDRINUSE startup dikecualikan); 0 loop retry gagal tanpa backoff (celah #5).
- [ ] **Boot-restore teruji**: satu drill recycle (atau simulasi stop-start penuh) berakhir dengan 3 port 200 **tanpa** intervensi manual owner (L7 masih butuh tangan owner → gagal).

### Status vs DoR pada 2026-11-15 21:24 WIB (bukti nyata)

| Item | Status | Bukti |
|---|---|---|
| 3 port 200 | ⚠️ parsial | :3000=200, :3031=200 (3× probe), :3032 /gateway/health=200; tapi RESTART :3031 otomatis jam 21:22 WIB (<10 mnt usia) |
| AT hijau | ⚠️ | baseline 79/79 (run-59); eksekusi verify terbaru menunggu siklus verify-5m |
| Repo sehat | ⚠️ | G-GIT2 tdk aktif, tapi `.env` ter-track & ada file agent lain berubah (providers.ts — sedang dikerjakan agent lain) |
| Identitas fresh | ✅ | FINGERPRINT.txt + presence/presence.json dibuat run-60d, tailscale online |
| Ledger hidup | ✅ | dokumen ini, 11 baris nyata |
| Boot-restore | ❌ | recycle 21:09 WIB butuh manual restart owner |
| LLM 200 | ❌ | 503 di dev.log |

**Keputusan**: belum READY utk daily use. Jalan tercepat menuju READY: celah #1 (boot-restore) + #2/#3 (coverage+heartbeat) + item DoR restart-otomatis, lalu LLM fix (#6).

---

*Pemeliharaan dokumen: baris LEDGER ditambah oleh run/apapun yang menyelesaikan langkah PEMBELAJARAN (§B2); TOP-10 direview tiap kali ada pola ≥2×; DoR dihitung ulang tiap git-guard cycle setelah DoR-checker dibuat. Sumber kebenaran tetap log mentah — dokumen ini hanya merangkum dgn sitasi.*
