# R48 — Runbook Author: bab "Recovery pasca-recycle sandbox" (task 60w10-b)
2026-11-15 · Edit hanya docs/RUNBOOK.md (sisipan 40 baris) + laporan ini. Sumber: docs/swarm/R45-postmortem.md, scripts/ecosystem_supervisor.sh (v4), ops/start_daemon.sh, FINGERPRINT.txt, presence/presence.json.

**Lokasi bab**: docs/RUNBOOK.md **§10b "Recovery pasca-recycle sandbox (R48; temuan R45)"** — baris 274–313, disisipkan antara §10 Troubleshooting dan §11 Referensi API (pola penomoran 7b/7c; §11 tak digeser). Sisipan terverifikasi `git diff`: 40 insertions.

**Outline bab** — intro (1 baris konteks recycle + aturan 1-agen) + blok bash 6 langkah berurutan + blok peringatan:
1. Cek `/home/z/my-project/ecosystem_state.json` + keepalive.log; validasi pidfile supervisor (kill -0 + cmdline cocok, anti reuse-PID).
2. Restart supervisor via protokol nested-orphan terbukti (setsid nohup; single-instance guard ambil alih pidfile basi) + verifikasi beat "supervisor started".
3. Control plane: bersihkan kill-switch sisa `rm ops/.daemon.stop` (sah hanya bila tak ada agen lain sedang stop — R45: file tercecer → no-resurrect) lalu `bash ops/start_daemon.sh` → health :3031.
4. Gateway :3032: `bun src/gateway.ts --port 3032 --target http://127.0.0.1:3031` (loopback-only) + GET /gateway/health.
5. Tailscale: `status` via CLI --socket lokal; NeedsLogin → re-auth `up`; IP berubah tiap recycle — pakai DNS name, jangan hardcode IP.
6. Tulis ulang FINGERPRINT.txt + presence/presence.json (data publik, pola run-60d); freshness >24 jam = temuan DoR.
**Peringatan multi-supervisor race (temuan R45)**: pidfile basi + tanpa lock tunggal → thrash spawn/stop paralel (grace 5000/1ms bertabrakan), flap :3031/:3032; aturan (a) satu agen per recovery, (b) stop terpusat stop_daemon.sh, .daemon.stop tak boleh tercecer tanpa pemilik/TTL, (c) tunggu supervisor lama exit bersih, (d) adopt/spawn tercatat di daemon_health.log + keepalive.log.

**Status**: ✅ selesai. Tidak menyentuh PROGRESS.md/worklog.md/ROLE_MATRIX.md/EVIDENCE.md/verify_at.sh; tanpa push/fetch, tanpa cron, tanpa restart service, tanpa menyentuh /home/z/blackhornet, tanpa echo token.
