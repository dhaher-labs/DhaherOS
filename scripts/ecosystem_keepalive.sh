#!/usr/bin/env bash
# Task 18 + Task 20 hardening: ecosystem keep-alive — anti-sleep sandbox + dev-server watchdog
# Loop tiap 10 menit: heartbeat log + pastikan Next.js dev server hidup + snapshot state JSON.
# Hardening (Task 20, berbasis bukti kill-test 19:53 + insiden hang 20:34):
#   (1) verifikasi restart pakai retry window 3x10s (cold start Next.js terukur 24s > window lama 20s)
#   (2) tulis keepalive_state.json atomik tiap cycle (repo_head, dev_server_http, heals_total, daemon_pid)
#   (3) guard single-instance via pidfile (cegah daemon ganda akibat restart manual/orphan)
# Dijalankan background via nohup; log ke /home/z/my-project/keepalive.log
set -u
PROJ=/home/z/my-project
HB="$PROJ/keepalive.log"
FLAG="$PROJ/.sandbox-heartbeat"
STATE="$PROJ/keepalive_state.json"
PIDFILE="$PROJ/.keepalive.pid"

# -- single-instance guard: keluar bila daemon lain masih hidup --
if [ -f "$PIDFILE" ]; then
  OLD=$(cat "$PIDFILE" 2>/dev/null || true)
  if [ -n "$OLD" ] && [ "$OLD" != "$$" ] && kill -0 "$OLD" 2>/dev/null; then
    echo "[$(TZ='Asia/Shanghai' date +'%F %T %z')] keepalive DUPlikat ditolak (pid $OLD masih hidup)" >> "$HB"
    exit 0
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

beat "keepalive started (pid $$, interval 600s)"

while true; do
  touch "$FLAG"

  # -- self-healing: repo blackhornet (re-clone otomatis pasca sandbox reset) --
  if git -C /home/z/blackhornet rev-parse main >/dev/null 2>&1; then
    HEAD=$(git -C /home/z/blackhornet rev-parse --short main 2>/dev/null || echo unknown)
    beat "repo blackhornet OK @ $HEAD"
  else
    beat "repo blackhornet hilang -> re-clone dari GitHub"
    GH2=$(awk 'NR==14{print; exit}' "$PROJ/upload/creds.txt" | tr -d '\r\n ')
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
    ( cd "$PROJ" && nohup bun run dev >> "$PROJ/dev.log" 2>&1 & )
    CODE2=000
    for i in 1 2 3; do
      sleep 10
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

  sleep 600
done
