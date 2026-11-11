#!/usr/bin/env bash
# ops/stop_daemon.sh — Fase 9 slice-1c (run-38): stop daemon supervisor + control plane anak.
# Urutan (spesifikasi slice-1c): touch ops/.daemon.stop (kill-switch — supervisor loop
# exit TANPA resurrect) → kill supervisor → kill control plane anak → fallback fuser
# :3031 → VERIFIKASI port bebas. Exit non-zero bila :3031 masih merespons.
set -u

ROOT="/home/z/my-project/dhaheros"
BASE="http://127.0.0.1:3031"
PIDFILE="$ROOT/ops/.daemon.pid"
CHILD_PID="$ROOT/logs/daemon-cp.pid"
STOP_FILE="$ROOT/ops/.daemon.stop"
LOG="$ROOT/ops/daemon_health.log"

ts() { date -u +%Y-%m-%dT%H:%M:%SZ; }
mkdir -p "$ROOT/ops" "$ROOT/logs"

# 1) kill-switch dulu — supervisor yang masih jalan akan exit bersih di iterasi berikutnya
touch "$STOP_FILE"
echo "$(ts) stop_daemon: kill-switch dipasang (ops/.daemon.stop)" >> "$LOG"

# 2) stop supervisor
if [ -f "$PIDFILE" ]; then
  DPID="$(cat "$PIDFILE" 2>/dev/null || true)"
  if [ -n "$DPID" ] && kill -0 "$DPID" 2>/dev/null; then
    kill "$DPID" 2>/dev/null
    echo "stop_daemon: supervisor (pid $DPID) dihentikan"
  fi
fi

# 3) stop control plane anak (jika ada pidfile)
if [ -f "$CHILD_PID" ]; then
  CPID="$(cat "$CHILD_PID" 2>/dev/null || true)"
  if [ -n "$CPID" ] && kill -0 "$CPID" 2>/dev/null; then
    kill "$CPID" 2>/dev/null
    echo "stop_daemon: control plane (pid $CPID) dihentikan"
  fi
fi
sleep 1.5

# 4) fallback: pastikan :3031 benar-benar bebas (termasuk instance adopt tanpa pidfile)
fuser -k -9 3031/tcp >/dev/null 2>&1 || true

# 5) verifikasi port bebas (maks ~10 dtk)
i=0
while curl -sf -m 1 "$BASE/api/health" >/dev/null 2>&1 && [ "$i" -lt 20 ]; do
  i=$((i+1)); sleep 0.5
done
if curl -sf -m 1 "$BASE/api/health" >/dev/null 2>&1; then
  echo "stop_daemon: GAGAL — :3031 masih merespons setelah stop (periksa manual)"
  exit 1
fi

rm -f "$PIDFILE" "$CHILD_PID"
echo "$(ts) stop_daemon: OK — supervisor+control plane berhenti, :3031 bebas, kill-switch terpasang" >> "$LOG"
echo "stop_daemon: OK — :3031 bebas; ops/.daemon.stop terpasang (jalankan ops/start_daemon.sh untuk start lagi — file tsb di-rm otomatis saat start sah)"
