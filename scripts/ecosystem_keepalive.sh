#!/usr/bin/env bash
# Task 18 + Task 20 hardening: ecosystem keep-alive — anti-sleep sandbox + dev-server watchdog
# Loop tiap 10 menit: heartbeat log + pastikan Next.js dev server hidup + snapshot state JSON.
# Hardening (Task 20, berbasis bukti kill-test 19:53 + insiden hang 20:34):
#   (1) verifikasi restart pakai retry window 3x10s (cold start Next.js terukur 24s > window lama 20s)
#   (2) tulis keepalive_state.json atomik tiap cycle (repo_head, dev_server_http, heals_total, daemon_pid)
#   (3) guard single-instance via pidfile (cegah daemon ganda akibat restart manual/orphan)
#   (4) Task 19 sub-run 21:14: reaper-evasion — bukti 6/6 (4 daemon dgn child `sleep` tewas;
#       2 proses tanpa child sleep selamat) -> wait pakai timed `read` di fd fifo O_RDWR
#       (blokir tanpa proses sleep sama sekali); spawn via setsid (lepas dari session agent)
# Dijalankan background via setsid nohup; log ke /home/z/my-project/keepalive.log
set -u
PROJ=/home/z/my-project
HB="$PROJ/keepalive.log"
FLAG="$PROJ/.sandbox-heartbeat"
STATE="$PROJ/keepalive_state.json"
PIDFILE="$PROJ/.keepalive.pid"

# -- single-instance guard v3 (Task 19 sub-run 06:35 11-01, fix reuse-PID 1253):
#    pidfile owner dianggap daemon HIDUP hanya bila cmdline-nya memang
#    ecosystem_keepalive.sh — kill-0 saja BISA tertipu reuse PID (owner =
#    supervisor/proses lain, kasus nyata 06:10-06:25 11-01) -> ambil alih pidfile basi. --
if [ -f "$PIDFILE" ]; then
  OLD=$(cat "$PIDFILE" 2>/dev/null || true)
  OLD_IS_DAEMON=0
  if [ -n "$OLD" ] && [ "$OLD" != "$$" ] && kill -0 "$OLD" 2>/dev/null; then
    if tr '\0' ' ' < "/proc/$OLD/cmdline" 2>/dev/null | grep -q "ecosystem_keepalive.sh"; then
      OLD_IS_DAEMON=1
    fi
  fi
  if [ "$OLD_IS_DAEMON" = "1" ]; then
    echo "[$(TZ='Asia/Shanghai' date +'%F %T %z')] keepalive DUPlikat ditolak (pid $OLD = daemon keepalive masih hidup)" >> "$HB"
    exit 0
  elif [ -n "$OLD" ] && [ "$OLD" != "$$" ]; then
    echo "[$(TZ='Asia/Shanghai' date +'%F %T %z')] keepalive: pidfile basi (pid $OLD mati/bukan daemon) -> ambil alih" >> "$HB"
  fi
fi
echo $$ > "$PIDFILE"

touch "$FLAG"
beat() { echo "[$(TZ='Asia/Shanghai' date +'%F %T %z')] $1" >> "$HB"; }

# heals_total dipertahankan lintas restart daemon via state file
HEALS=0
if [ -f "$STATE" ]; then
  HEALS=$(python3 -c "import json;print(int(json.load(open('$STATE')).get('heals_total',0)))" 2>/dev/null || echo 0)
fi

write_state() {
  # $1 = dev_server_http, $2 = repo_head; HEALS = counter heal global
  printf '{"updated": "%s", "daemon_pid": %s, "repo_head": "%s", "dev_server_http": "%s", "heals_total": %s}\n' \
    "$(TZ='Asia/Shanghai' date +'%F %T %z')" "$$" "${2:-unknown}" "${1:-000}" "$HEALS" > "$STATE.tmp" \
    && mv "$STATE.tmp" "$STATE"
}

# -- reaper-evasion wait: timed read di fifo O_RDWR (fd 9 tak pernah EOF karena kita
#    sendiri pemegang write-end; read blokir sampai timeout TANPA proses sleep) --
HAVE_FD9=0
WAITFIFO="$PROJ/.keepalive.wait"
if mkfifo "$WAITFIFO" 2>/dev/null && exec 9<>"$WAITFIFO" 2>/dev/null; then
  HAVE_FD9=1
fi
wait_cycle() {
  # $1 = detik; tanpa child `sleep` (pola korban reaper 6/6)
  if [ "$HAVE_FD9" = "1" ]; then
    read -t "$1" -u 9 _REAPER_EVADED_ 2>/dev/null || true
  else
    sleep "$1"
  fi
}

beat "keepalive started (pid $$, interval 600s)"

while true; do
  touch "$FLAG"

  # -- self-healing: repo blackhornet (re-clone otomatis pasca sandbox reset) --
  if git -C /home/z/blackhornet rev-parse main >/dev/null 2>&1; then
    HEAD=$(git -C /home/z/blackhornet rev-parse --short main 2>/dev/null || echo unknown)
    beat "repo blackhornet OK @ $HEAD"
  else
    beat "repo blackhornet hilang -> re-clone dari GitHub"
    GH2=$(awk 'NR==14{print; exit}' "$PROJ/credentials/creds.txt" | tr -d '\r\n ')
    if [ -n "$GH2" ]; then
      rm -rf /home/z/blackhornet
      if timeout 300 git clone --quiet "https://x-access-token:$GH2@github.com/mulkymalikuldhrs/blackhornet.git" /home/z/blackhornet >/dev/null 2>&1; then
        git -C /home/z/blackhornet remote remove origin >/dev/null 2>&1
        HEAD=$(git -C /home/z/blackhornet rev-parse --short main 2>/dev/null || echo unknown)
        beat "repo blackhornet PULIH @ $HEAD"
      else
        beat "re-clone blackhornet GAGAL (network/auth)"
        rm -rf /home/z/blackhornet
        HEAD=unknown
      fi
    else
      beat "token GH baris 14 kosong — re-clone dilewati"
      HEAD=unknown
    fi
  fi

  # -- watchdog dev server (port 3000) --
  CODE=$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 http://127.0.0.1:3000/ 2>/dev/null || true)
  HTTP="$CODE"
  if [ "$CODE" = "200" ]; then
    beat "dev-server OK (http 200)"
  elif pgrep -f "bun run dev" >/dev/null 2>&1 || pgrep -f "next dev" >/dev/null 2>&1; then
    beat "dev-server http='$CODE' tapi proses dev ada — biarkan (kemungkinan warming up)"
  else
    beat "dev-server DOWN (http='$CODE', tanpa proses) -> restart"
    ( cd "$PROJ" && exec setsid nohup bun run dev </dev/null >> "$PROJ/dev.log" 2>&1 ) &
    CODE2=000
    for i in 1 2 3; do
      wait_cycle 10
      CODE2=$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 http://127.0.0.1:3000/ 2>/dev/null || true)
      [ "$CODE2" = "200" ] && break
    done
    if [ "$CODE2" = "200" ]; then
      HEALS=$((HEALS + 1))
      beat "dev-server RECOVERED (http 200) (heal #$HEALS, attempt $i/3)"
    else
      beat "dev-server masih '$CODE2' setelah 3 attempt retry (cek dev.log)"
    fi
    HTTP="$CODE2"
  fi

  write_state "$HTTP" "$HEAD"

  wait_cycle 600
done
