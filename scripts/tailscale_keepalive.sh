#!/bin/bash
# tailscale_keepalive.sh — Task 34-b tailscale-prep
# Cek proses tailscaled (userspace-networking); bila mati -> restart dengan
# statedir SAMA (/home/z/my-project/.tailscale_state) sehingga state login
# bertahan dan TIDAK perlu auth ulang. Log 1 baris ke keepalive.log saat restart.
# CATATAN: script ini TIDAK dipasang ke cron (integrasi cron = keputusan
# supervisor utama). ecosystem_supervisor.sh sudah punya watchdog serupa
# (cycle 60s) via wrapper /home/z/.tailscale-bin/tailscaled.

TS_BIN="/home/z/my-project/tools/tailscale/tailscaled"
STATE_DIR="/home/z/my-project/.tailscale_state"
SOCK="/home/z/my-project/tools/tailscale/tailscaled.sock"
KEEPALIVE_LOG="/home/z/my-project/keepalive.log"
TS_LOG="/home/z/my-project/.tailscale_state/tailscaled.log"

# pgrep pattern spesifik path install 34-b (tidak match proses lain / diri sendiri)
if ! pgrep -f "tools/tailscale/tailscaled" >/dev/null 2>&1; then
  mkdir -p "$STATE_DIR"
  setsid nohup "$TS_BIN" \
    --tun=userspace-networking \
    --socket="$SOCK" \
    --socks5-server=127.0.0.1:1055 \
    --outbound-http-proxy-listen=127.0.0.1:1056 \
    --statedir="$STATE_DIR" \
    >> "$TS_LOG" 2>&1 < /dev/null &
  echo "[$(date '+%F %T')] [tailscale_keepalive] tailscaled DOWN -> RESTARTED userspace-networking (socks5 127.0.0.1:1055, statedir dipertahankan, login persisten)" >> "$KEEPALIVE_LOG"
fi
