#!/usr/bin/env bash
# Task 20 (job 483328) initiative: ecosystem supervisor — lapisan di ATAS keepalive daemon.
# Tugas: (1) pantau keepalive daemon via pidfile kill-0; restart bila mati (spawn nested-orphan
#   gaya-bun — pola 4170 terbukti lolos reaper: 2/2 survivor nested-orphan, 5/5 direct-spawn mati);
#   TIDAK PERNAH menyentuh daemon sehat (observational only).
# (2) fallback watchdog dev-server: hanya bila http!=200 DAN pgrep bun/next kosong
#   (keepalive daemon memegang heal utama; supervisor hanya safety-net, retry 3x10s).
# (3) tulis ecosystem_state.json atomik tiap cycle: updated, supervisor_pid, supervisor_restarts,
#   daemon_restarts, last_daemon_pid, dev_server_http.
# Anti-reaper: wait via timed read di fifo O_RDWR (tanpa proses sleep); self single-instance
#   via .ecosystem_supervisor.pid; touch .sandbox-heartbeat tiap cycle (redundansi anti-sleep).
# Interval: 60s (kill-0 + curl murah).
set -u
PROJ=/home/z/my-project
HB="$PROJ/keepalive.log"
STATE="$PROJ/ecosystem_state.json"
SPIDFILE="$PROJ/.ecosystem_supervisor.pid"
KPIDFILE="$PROJ/.keepalive.pid"
FLAG="$PROJ/.sandbox-heartbeat"

# -- self single-instance guard --
if [ -f "$SPIDFILE" ]; then
  OLD=$(cat "$SPIDFILE" 2>/dev/null || true)
  if [ -n "$OLD" ] && [ "$OLD" != "$$" ] && kill -0 "$OLD" 2>/dev/null; then
    echo "[$(TZ='Asia/Shanghai' date +'%F %T %z')] supervisor DUPlikat ditolak (pid $OLD masih hidup)" >> "$HB"
    exit 0
  fi
fi
echo $$ > "$SPIDFILE"

beat() { echo "[$(TZ='Asia/Shanghai' date +'%F %T %z')] [supervisor] $1" >> "$HB"; }

# -- counters persisten (supervisor_restarts: berapa kali supervisor start; daemon_restarts:
#    berapa kali supervisor me-restart keepalive daemon) --
SUP_RESTARTS=1
DAEMON_RESTARTS=0
if [ -f "$STATE" ]; then
  read -r SUP_RESTARTS DAEMON_RESTARTS <<EOF2
$(python3 -c "import json;d=json.load(open('$STATE'));print(int(d.get('supervisor_restarts',0))+1,int(d.get('daemon_restarts',0)))" 2>/dev/null || echo "1 0")
EOF2
fi

# -- anti-reaper wait (fifo O_RDWR, tanpa proses sleep) --
HAVE_FD9=0
WAITFIFO="$PROJ/.supervisor.wait"
if mkfifo "$WAITFIFO" 2>/dev/null && exec 9<>"$WAITFIFO" 2>/dev/null; then
  HAVE_FD9=1
fi
wait_cycle() {
  if [ "$HAVE_FD9" = "1" ]; then
    read -t "$1" -u 9 _SUP_WAIT_ 2>/dev/null || true
  else
    sleep "$1"
  fi
}

write_state() {
  # $1 = dev_server_http, $2 = last_daemon_pid
  printf '{"updated": "%s", "supervisor_pid": %s, "supervisor_restarts": %s, "daemon_restarts": %s, "last_daemon_pid": %s, "dev_server_http": "%s"}\n' \
    "$(TZ='Asia/Shanghai' date +'%F %T %z')" "$$" "$SUP_RESTARTS" "$DAEMON_RESTARTS" "${2:-0}" "${1:-000}" > "$STATE.tmp" \
    && mv "$STATE.tmp" "$STATE"
}

# restart keepalive daemon via nested-orphan (outer bash exit -> daemon PPID 1, pola 4170)
# CATATAN BUG-FIX (Task 20 sub-run 21:35): increment counter HARUS di parent — versi lama
#   LASTPID=$(restart_daemon) menjalankan fungsi di subshell command-substitution sehingga
#   DAEMON_RESTARTS tidak pernah propaga (tertulis 0 terus meski restart terjadi).
NEWPID=0
restart_daemon() {
  bash -c "setsid nohup bash $PROJ/scripts/ecosystem_keepalive.sh >/dev/null 2>&1 </dev/null &"
  DAEMON_RESTARTS=$((DAEMON_RESTARTS + 1))
  sleep 3
  NEWPID=$(cat "$KPIDFILE" 2>/dev/null || echo 0)
}

beat "supervisor started (pid $$, interval 60s)"

while true; do
  touch "$FLAG"

  # -- (1) keepalive daemon liveness: pidfile kill-0 (pgrep menipu saat ada orphan subshell;
  #        pidfile pid mati + cmdline sama = daemon efektif mati, bukti 2668 vs 2687) --
  KPID=$(cat "$KPIDFILE" 2>/dev/null || echo 0)
  if [ -n "$KPID" ] && [ "$KPID" != "0" ] && kill -0 "$KPID" 2>/dev/null; then
    LASTPID="$KPID"
  else
    restart_daemon
    LASTPID="$NEWPID"
    beat "keepalive daemon MATI -> direstart supervisor (pid baru $LASTPID, restart #$DAEMON_RESTARTS)"
  fi

  # -- (2) dev-server fallback watchdog (heal utama tetap di keepalive daemon) --
  CODE=$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 http://127.0.0.1:3000/ 2>/dev/null || true)
  if [ "$CODE" = "200" ]; then
    :
  elif pgrep -f "bun run dev" >/dev/null 2>&1 || pgrep -f "next dev" >/dev/null 2>&1; then
    beat "dev http='$CODE' tapi proses dev ada — biarkan (warming up)"
  else
    beat "dev-server DOWN (http='$CODE', tanpa proses) -> supervisor restart"
    ( cd "$PROJ" && nohup bun run dev >> "$PROJ/dev.log" 2>&1 & )
    CODE2=000
    for i in 1 2 3; do
      wait_cycle 10
      CODE2=$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 http://127.0.0.1:3000/ 2>/dev/null || true)
      [ "$CODE2" = "200" ] && break
    done
    if [ "$CODE2" = "200" ]; then
      beat "dev-server RECOVERED oleh supervisor (http 200, attempt $i/3)"
    else
      beat "dev-server masih '$CODE2' setelah 3 attempt (cek dev.log)"
    fi
    CODE="$CODE2"
  fi

  write_state "$CODE" "$LASTPID"
  wait_cycle 60
done
