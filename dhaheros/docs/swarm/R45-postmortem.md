# R45 — Post-Mortem Insiden 2026-11-15 (task 60w9-d, READ-ONLY)

Sumber: ops/daemon_health.log (UTC), /home/z/my-project/keepalive.log (+0800), PROGRESS.md Blockers G-GIT2, FINGERPRINT.txt.

## Timeline (WIB = UTC+7)
- 21:09 — recycle sandbox: pidfile basi (pid 1285 mati) → supervisor diambil alih (restart #56); :3031/:3000 sempat down.
- 21:10 — tailscale NeedsLogin → re-auth OK, node baru dhaheros-sandbox-2, IP drift 100.118.62.94 → 100.86.62.69; FINGERPRINT/presence basi (hanya ditulis ulang manual run-60d 21:24).
- 21:18:30 — supervisor 2509 + control plane :3031 start; beat 200 normal (14:18:30Z).
- 21:21–21:22 — beat code=000 3x berturut → :3031 down; supervisor heal otomatis (cp 4187, OK 1 dtk) — auto-heal BEKERJA.
- 21:24:04 — kill-switch ops/.daemon.stop (dipasang sub-agen via stop_daemon.sh) terdeteksi → supervisor exit TANPA resurrect → :3031 down.
- 21:36–21:45 — thrash multi-agen: ≥3 siklus "supervisor start → stop_daemon pasang kill-switch (grace 5000/1ms) → exit" (pids 14603/14660, 19331/19381, 23099/23162); 21:42 supervisor 18468 adopt CP, 21:42:37 exit krn kill-switch sisa.
- 22:01 — .daemon.stop MASIH ADA (mtime 15:01:44Z, tercecer) → supervisor baru langsung exit; :3031 tetap down; 22:32–22:56 cp/gw flapping berulang di supervisor v5.

## Akar masalah
1. Kill-switch tanpa ownership/TTL: .daemon.stop global & anonymous — sub-agen mana pun memasang, tak ada pemilik, TTL, atau pembersihan → file tercecer membuat supervisor menyerah permanen (no-resurrect) → :3031 down.
2. Multi-supervisor race pasca-recycle: pidfile basi + tanpa lock tunggal → agen paralel spawn & stop bersamaan (grace 5000/1ms bertabrakan) → thrash & flap :3031/:3032.
3. Identitas jaringan tidak auto-sync: NeedsLogin + IP berganti tiap recycle, FINGERPRINT/presence basi sampai diperbaiki manual; G-GIT2 (.git hilang 2x) bikin jejak recovery hanya tersimpan di repo induk/keepalive.log, bukan repo dhaheros.

## Mitigasi (konkret, terurut prioritas)
1. Kill-switch ownership check: stop_daemon.sh menulis {agent_id, pid, ts, ttl_ms≤300s} ke .daemon.stop; supervisor hanya hormati jika owner aktif cocok ATAU TTL kedaluwarsa; hapus file saat exit bersih + auto-prune file basi >ttl → no-resurrect hanya sah untuk owner.
2. FINGERPRINT auto-sync: hook di start supervisor/keepalive — `tailscale status --json` → perbarui FINGERPRINT.txt + presence/presence.json, alarm drift IP; larang hardcode IP (pakai MagicDNS dhaheros-sandbox-2.tail429060.ts.net).
3. Single-instance supervisor: flock ops/.supervisor.lock + validasi pidfile (pid+start-time); sub-agen wajib start_daemon.sh mode adopt (anti dobel, sudah ada) & stop terpusat ber-agent_id; catat adopt/spawn di daemon_health.log utk audit.

Batasan kepatuhan: dokumen ini di docs/swarm/** saja; tanpa push/fetch, tanpa cron, tanpa restart service, tanpa menyentuh /home/z/blackhornet & PROGRESS/worklog/ROLE_MATRIX/EVIDENCE.
