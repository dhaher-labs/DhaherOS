# R61 — Recovery Drill pasca-recycle sandbox total (DOKUMEN, bukan eksekusi) — sinkron RUNBOOK §10b (R48)

Aturan utama: SATU agen eksekutor (lainnya standby), 6 langkah §10b BERURUTAN — jangan loncat; verifikasi tiap langkah sebelum lanjut.

## Urutan start aman + verifikasi (perintah lengkap: docs/RUNBOOK.md §10b)
1. Diagnosa: `cat /home/z/my-project/ecosystem_state.json` + `tail keepalive.log`; validasi pidfile supervisor (`kill -0` + cmdline cocok, anti reuse-PID). ✅ kondisi awal tercatat.
2. Supervisor ecosystem (watchdog :3000/:3031/:3032): `setsid nohup bash scripts/ecosystem_supervisor.sh` (protokol nested-orphan; single-instance guard ambil alih pidfile basi). ✅ `grep "supervisor started" keepalive.log`.
3. Control plane :3031: `rm -f ops/.daemon.stop` (sah HANYA bila tak ada agen lain sedang stop) → `bash ops/start_daemon.sh` (adopt, anti spawn dobel). ✅ `curl -sf http://127.0.0.1:3031/api/health` → 200.
4. Gateway :3032: `setsid nohup bun src/gateway.ts --port 3032 --target http://127.0.0.1:3031` (bind loopback-only). ✅ `curl -sf http://127.0.0.1:3032/gateway/health` → 200.
5. Tailscale: status via CLI lokal (`tools/tailscale/tailscale --socket=tools/tailscale/tailscaled.sock status`); NeedsLogin → `up` (re-auth, pola keepalive dhos-tailscale). ✅ baris-1 = self, tanpa marker offline.
6. Identitas node: tulis ulang `FINGERPRINT.txt` + `presence/presence.json` (data PUBLIK saja, pola run-60d). ✅ timestamp < 24 jam (freshness DoR).

## Kriteria sukses total
:3031 + :3032 health 200; beat `code=200` muncul di `ops/daemon_health.log` (interval 30 dtk); tailscale self online; FINGERPRINT/presence fresh. Task tertinggal `running` → otomatis `uncertain` saat boot (event `recovery`/`service_boot`) — selesaikan via `POST /api/tasks/:id/reconcile` (idempoten) atau keputusan manusia (non-idempoten); TANPA sukses palsu.

## Jebakan umum (temuan R45)
- Multi-supervisor race: pidfile basi + agen paralel spawn/stop (grace 5000/1ms bertabrakan) → thrash + flap :3031/:3032. Mitigasi: 1 agen per recovery; tunggu supervisor lama exit bersih; adopt/spawn ter-audit di `daemon_health.log` + `keepalive.log`.
- Kill-switch file: `ops/.daemon.stop` tercecer (anonymous, tanpa pemilik/TTL) → supervisor exit & no-resurrect permanen. Pembersihan sah hanya bila tak ada agen lain sedang stop; stop wajib terpusat via `ops/stop_daemon.sh`.
- FINGERPRINT stale: identitas node >24 jam / IP lama di-hardcode = temuan DoR; IP berubah TIAP recycle — selalu pakai DNS name (`dhaheros-sandbox-*.tail*.ts.net`), bukan IP.
- Tailscale re-auth: recycle → node baru + NeedsLogin; wajib `tailscale up` (langkah 5) SEBELUM menulis FINGERPRINT/presence (langkah 6), jika tidak identitas yang ditulis basi.

Batasan: dokumen read-only, tidak dieksekusi kali ini; tanpa restart/push/fetch/cron; token tidak di-echo; tidak menyentuh /home/z/blackhornet.
