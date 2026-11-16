#!/usr/bin/env bash
# ops/gateway_start.sh — launcher gateway :3032 (pola detach sama dgn start_daemon.sh:
# setsid nohup dari FILE skrip — proses anak terbukti survive antar-sesi, 2/2 peluncuran
# langsung `setsid nohup bash -c` dari tool call mati diam antar panggilan).
# Idempotent: :3032 sudah hidup → no-op. PID di logs/gateway.pid, log logs/gateway.log.
set -u
ROOT="/home/z/my-project/dhaheros"
LOG="$ROOT/logs/gateway.log"
PIDFILE="$ROOT/logs/gateway.pid"

if curl -sf -m 3 http://127.0.0.1:3032/gateway/health >/dev/null 2>&1; then
  echo "gateway_start: :3032 sudah hidup — no-op"
  exit 0
fi
cd "$ROOT"
setsid nohup bash -c 'cd /home/z/my-project/dhaheros && exec bun src/gateway.ts' >> "$LOG" 2>&1 &
GPID=$!
echo "$GPID" > "$PIDFILE"
i=0
while [ "$i" -lt 20 ]; do
  if curl -sf -m 2 http://127.0.0.1:3032/gateway/health >/dev/null 2>&1; then
    echo "gateway_start: OK pid=$GPID (:3032 health 200)"
    exit 0
  fi
  i=$((i+1)); sleep 0.5
done
echo "gateway_start: GAGAL — :3032 tidak respons setelah 10 dtk (log: $LOG)"
exit 1
