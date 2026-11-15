# R105 — Error-Budget Manager (read-only, 2026-11-15 15:51 UTC)
Sumber: ops/daemon_health.log & keepalive.log **HILANG** (reset sandbox, boot 15:48:31Z per /tmp/boot-timeline.log) → fallback: keepalive_state.json, ECOSYSTEM_OPS.md, live probe.

## Data 24 jam terakhir
- Beat code=200 vs gagal/RESTART: **N/A** — ops/daemon_health.log 0 baris tersisa; 24h terakhir tidak terukur (bukan 100%).
- Telemetri terakhir yang selamat: keepalive_state.json @ 2026-11-14 00:11:53+0800 → dev_server_http=200, heals_total=1, daemon_pid=1300.
- Counter stale (10-29): daemon_starts=26, heals=2 → diabaikan (lebih tua dari state file).

## MTTR kasar (desain skrip + riwayat terverifikasi)
- Restart :3031 (start_daemon.sh): deteksi 3 beat gagal × 30s + recovery ≤20s ≈ **2 menit**.
- Heal :3000 (ecosystem_keepalive.sh, retry 3×10s; cold start Next.js terukur 24s) ≈ **24–48 detik** (3× end-to-end).

## Error budget bulanan (target 99%)
- 30 hari = 43.200 menit × 1% = **432 menit** downtime/bulan = 864 beat gagal (dari 86.400 beat @30s) ≈ 216 restart × 2 menit.

## Status hari ini (live probe 15:51 UTC)
- :3000 dev = **200 OK** (boot 15:49, ready 699 ms — uptime terukur baru ~3 menit pasca reset).
- :3031 control plane = **000 DOWN** (daemon pid 17847 mati; keepalive 1300 & supervisor 1285 juga mati).
- Burn rate: tiap jam :3031 tetap down = 60 menit = **13,9% budget bulanan**; observabilitas mati 24 jam = burn tak terhitung.
- Verdict: **TIDAK COMPLIANT** — 1/2 service down + 2 log monitoring hilang; tidak ada dasar klaim 99%.

## Next action (di luar scope read-only R105 — tidak dieksekusi)
1. `bash ops/start_daemon.sh` → pulihkan :3031 + regen daemon_health.log. 2. Re-arm `scripts/ecosystem_keepalive.sh` → regen keepalive.log. 3. Hitung ulang budget; window 24h dinyatakan lost-window.
