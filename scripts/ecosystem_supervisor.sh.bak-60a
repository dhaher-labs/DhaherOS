#!/usr/bin/env bash
# ecosystem_supervisor_v4 — TAILSCALE STATUS+AUTH GUARD (mandat pemilik 2026-11-11:
# 'sambung dan online tailscale serta cron schedule untuk tailscale setiap 10 menit').
# Catatan platform: cron agent-turn BARU dibatasi ~3x/hari, mandat 10-menit dipindah ke
# loop internal supervisor ini (3b: status+re-auth tiap 10 cycle ~ 10 menit).
# Perubahan vs v3 (logika v3 dipertahankan penuh): tambah (3b) tailscale status+auth guard.
# v3 — TAILSCALE STAGING (Task 22, 2026-11-06, directif USER tailscale): tambah (3) tailscaled watchdog.
# CATATAN LAYOUT BARU (Task 34-b, 2026-11-11): wrapper /home/z/.tailscale-bin/tailscaled mengarahkan
# daemon ke binari baru: statedir /home/z/my-project/.tailscale_state, socket
# /home/z/my-project/tools/tailscale/tailscaled.sock (arg di baris (3) diabaikan wrapper).
# CLI: /home/z/my-project/tools/tailscale/tailscale --socket=/home/z/my-project/tools/tailscale/tailscaled.sock <cmd>
# JANGAN jalankan file ini secara manual bersama supervisor live (single-instance guard
# akan menolak; ini adalah artefak adopsi, bukan proses).
#
# ADOPSI (prosedur aman, hindari edit-file-live bash):
#   1. Pastikan supervisor lama MATI: kill -0 $(cat .ecosystem_supervisor.pid) gagal,
#      ATAU matikan terkontrol: kill $(cat /home/z/my-project/.ecosystem_supervisor.pid)
#   2. cp /home/z/my-project/scripts/ecosystem_supervisor_v2.sh \
#         /home/z/my-project/scripts/ecosystem_supervisor.sh   (hanya saat mati)
#   3. Start ulang via protokol nested-orphan terbukti (watchdog 484294 3d / manual):
#      bash -c 'setsid nohup bash /home/z/my-project/scripts/ecosystem_supervisor.sh >/dev/null 2>&1 &'
#   4. Verifikasi: pidfile baru + kill -0 + beat "supervisor started" di keepalive.log.
#
# HARDENING v2 (di atas logika terbukti v1 yang dipertahankan penuh):
#   (1b) Daemon-stalled detection: usia mtime keepalive_state.json > 1800s (3 cycle x 10 mnt)
#        padahal pidfile hidup -> daemon proses hidup tapi beku -> restart + alert.
#        Hanya dievaluasi bila TIDAK ada restart di langkah (1) cycle yang sama (anti double-restart).
#   (1c) Crash-loop alert: >=3 restart daemon dalam <900s -> beat ALERT sekali per kejadian
#        (in-memory per masa hidup supervisor; counter kumulatif tetap di ecosystem_state.json).
#
# Logika v1 yang dipertahankan: single-instance guard pidfile; counter persisten; anti-reaper
# fifo wait; nested-orphan restart (pola 4170); fallback dev-server 60s + guard pgrep + retry
# 3x10s; write_state atomik; heartbeat touch.
#
# (3) TAILSCALED WATCHDOG: non-root userspace-networking (sandbox tanpa /dev/net/tun & sudo).
#     Node tailnet: blackhornet-sandbox 100.93.205.83 — peer USER: dhaher-labs (Windows).
#     State: /home/z/.tailscale/tailscaled.state — setelah up sekali, reconnect otomatis.
#     CLI: /home/z/.tailscale-bin/tailscale --socket=/home/z/.tailscale/tailscaled.sock <cmd>
set -u
PROJ=/home/z/my-project
HB="$PROJ/keepalive.log"
STATE="$PROJ/ecosystem_state.json"
SPIDFILE="$PROJ/.ecosystem_supervisor.pid"
KPIDFILE="$PROJ/.keepalive.pid"
FLAG="$PROJ/.sandbox-heartbeat"
KSTATE="$PROJ/keepalive_state.json"

# -- self single-instance guard v3 (Task 19 sub-run 06:35 11-01, fix reuse-PID):
#    owner pidfile = supervisor HIDUP hanya bila cmdline memang
#    ecosystem_supervisor.sh — kill-0 saja tertipu reuse PID -> ambil alih pidfile basi. --
if [ -f "$SPIDFILE" ]; then
  OLD=$(cat "$SPIDFILE" 2>/dev/null || true)
  OLD_IS_SUP=0
  if [ -n "$OLD" ] && [ "$OLD" != "$$" ] && kill -0 "$OLD" 2>/dev/null; then
    if tr '\0' ' ' < "/proc/$OLD/cmdline" 2>/dev/null | grep -q "ecosystem_supervisor.sh"; then
      OLD_IS_SUP=1
    fi
  fi
  if [ "$OLD_IS_SUP" = "1" ]; then
    echo "[$(TZ='Asia/Shanghai' date +'%F %T %z')] supervisor DUPlikat ditolak (pid $OLD = supervisor masih hidup)" >> "$HB"
    exit 0
  elif [ -n "$OLD" ] && [ "$OLD" != "$$" ]; then
    echo "[$(TZ='Asia/Shanghai' date +'%F %T %z')] supervisor: pidfile basi (pid $OLD mati/bukan supervisor) -> ambil alih" >> "$HB"
  fi
fi
echo $$ > "$SPIDFILE"

beat() { echo "[$(TZ='Asia/Shanghai' date +'%F %T %z')] [supervisor] $1" >> "$HB"; }

# -- counters persisten --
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

NEWPID=0
TS_CYCLES=0
# epoch timestamps daemon-restart (in-memory, utk crash-loop alert)
RESTART_EPOCHS=""
restart_daemon() {
  bash -c "setsid nohup bash $PROJ/scripts/ecosystem_keepalive.sh >/dev/null 2>&1 </dev/null &"
  DAEMON_RESTARTS=$((DAEMON_RESTARTS + 1))
  RESTART_EPOCHS="$RESTART_EPOCHS $(date +%s)"
  sleep 3
  NEWPID=$(cat "$KPIDFILE" 2>/dev/null || echo 0)
}

crashloop_check() {
  # 3 restart terakhir dalam <900s -> ALERT (sekali per kejadian: cek jarak ke restart ke-3 terakhir)
  set -- $RESTART_EPOCHS
  if [ "$#" -ge 3 ]; then
    THIRD_LAST=$(eval "echo \${$(($# - 2))}")
    NOW=$(date +%s)
    if [ $((NOW - THIRD_LAST)) -lt 900 ]; then
      beat "ALERT: daemon crash-loop terdeteksi (>=3 restart dalam <15 menit, total $DAEMON_RESTARTS) — periksa dev.log/keepalive.log"
      RESTART_EPOCHS=""  # reset agar alert tidak berulang tiap cycle untuk kejadian sama
    fi
  fi
}

stalled_check() {
  # Dipanggil HANYA bila daemon terdeteksi hidup di langkah (1) cycle ini.
  if [ ! -f "$KSTATE" ]; then
    beat "ALERT: keepalive_state.json hilang padahal daemon hidup -> restart daemon"
    restart_daemon
    LASTPID="$NEWPID"
    return
  fi
  MTIME=$(stat -c %Y "$KSTATE" 2>/dev/null || echo 0)
  NOW=$(date +%s)
  AGE=$((NOW - MTIME))
  if [ "$AGE" -gt 1800 ]; then
    beat "ALERT: keepalive_state.json usia ${AGE}s > 1800s (daemon hidup tapi STALLED) -> restart daemon"
    restart_daemon
    LASTPID="$NEWPID"
  fi
}

beat "supervisor v2 started (pid $$, interval 60s, hardening: stalled+crashloop)"

while true; do
  touch "$FLAG"
  RESTARTED=0

  # -- (1) keepalive daemon liveness v3 (Task 19 sub-run 06:35 11-01, fix reuse-PID):
  #    KPID dipercaya hanya bila != $$ DAN cmdline owner = ecosystem_keepalive.sh --
  KPID=$(cat "$KPIDFILE" 2>/dev/null || echo 0)
  KALIVE=0
  if [ -n "$KPID" ] && [ "$KPID" != "0" ] && [ "$KPID" != "$$" ] && kill -0 "$KPID" 2>/dev/null; then
    if tr '\0' ' ' < "/proc/$KPID/cmdline" 2>/dev/null | grep -q "ecosystem_keepalive.sh"; then
      KALIVE=1
    fi
  fi
  if [ "$KALIVE" = "1" ]; then
    LASTPID="$KPID"
  else
    restart_daemon
    RESTARTED=1
    LASTPID="$NEWPID"
    beat "keepalive daemon MATI -> direstart supervisor (pid baru $LASTPID, restart #$DAEMON_RESTARTS)"
    crashloop_check
  fi

  # -- (1b) v2: stalled detection (hanya bila daemon hidup & tak di-restart cycle ini) --
  if [ "$RESTARTED" = "0" ]; then
    stalled_check
  fi

  # -- (2) dev-server fallback watchdog (heal utama tetap di keepalive daemon) --
  CODE=$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 http://127.0.0.1:3000/ 2>/dev/null || true)
  if [ "$CODE" = "200" ]; then
    :
  elif pgrep -f "bun run dev" >/dev/null 2>&1 || pgrep -f "next dev" >/dev/null 2>&1; then
    beat "dev http='$CODE' tapi proses dev ada — biarkan (warming up)"
  else
    beat "dev-server DOWN (http='$CODE', tanpa proses) -> supervisor restart"
    ( cd "$PROJ" && exec setsid nohup bun run dev </dev/null >> "$PROJ/dev.log" 2>&1 ) &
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

  # -- (3) tailscaled watchdog (v3, Task 22 tailscale 11-06) --
  if ! pgrep -f "tailscaled --tun=userspace-networking" >/dev/null 2>&1; then
    beat "tailscaled DOWN -> supervisor restart (userspace-networking + socks5 127.0.0.1:1055)"
    bash -c "setsid nohup /home/z/.tailscale-bin/tailscaled --tun=userspace-networking --socket=/home/z/.tailscale/tailscaled.sock --statedir=/home/z/.tailscale --port=41641 --socks5-server=127.0.0.1:1055 --outbound-http-proxy-listen=127.0.0.1:1056 >/home/z/.tailscale/tailscaled.log 2>&1 </dev/null &"
  fi

  # -- (3b) tailscale STATUS+AUTH guard v4.1 (mandat pemilik 2026-11-11: cek ~tiap 10 menit) --
  # v4.1: evaluasi HANYA baris-1 status (self) — v4 false-positive match 'offline' milik PEER
  #       (mis. dhaher-labs offline) — plus re-check 5 dtk sebelum re-auth (anti flap transient).
  TS_CYCLES=$((TS_CYCLES + 1))
  if [ $((TS_CYCLES % 10)) -eq 1 ]; then
    TSCLI=/home/z/my-project/tools/tailscale/tailscale
    TSSOCK=/home/z/my-project/tools/tailscale/tailscaled.sock
    TSSELF=$("$TSCLI" --socket="$TSSOCK" status 2>&1 | head -1 || true)
    case "$TSSELF" in
      *dhaheros-sandbox*)
        case "$TSSELF" in
          *offline*|*"logged out"*|*NeedsLogin*)
            sleep 5
            TSSELF2=$("$TSCLI" --socket="$TSSOCK" status 2>&1 | head -1 || true)
            case "$TSSELF2" in
              *offline*|*"logged out"*|*NeedsLogin*)
                beat "tailscale SELF bermasalah 2x berurutan ($TSSELF2) -> re-auth in-memory dari Tails.txt"
                TSK=$(grep -oE 'tskey-auth-[A-Za-z0-9+/=_-]+' /home/z/my-project/credentials/Tails.txt 2>/dev/null | head -1)
                if [ -n "$TSK" ]; then
                  "$TSCLI" --socket="$TSSOCK" up --authkey="$TSK" --hostname=dhaheros-sandbox >/dev/null 2>&1 || true
                  unset TSK
                  TSNEW=$("$TSCLI" --socket="$TSSOCK" status 2>&1 | head -1 || true)
                  beat "tailscale re-auth selesai; status baris-1: $TSNEW"
                else
                  beat "ALERT: auth key tidak ditemukan di Tails.txt (re-auth dilewati)"
                fi
                ;;
              *)
                : # flap transient pulih sendiri dalam 5 dtk — tanpa aksi
                ;;
            esac
            ;;
          *)
            : # sehat: self online, tanpa aksi
            ;;
        esac
        ;;
      *)
        beat "tailscale status tidak menunjukkan dhaheros-sandbox (cek daemon/socket): $TSSELF"
        ;;
    esac
  fi

  write_state "$CODE" "$LASTPID"
  wait_cycle 60
done
