#!/usr/bin/env bash
# Task 18: ecosystem keep-alive — anti-sleep sandbox + dev-server watchdog
# Loop tiap 10 menit: heartbeat log + pastikan Next.js dev server hidup.
# Dijalankan background via nohup; log ke /home/z/my-project/keepalive.log
set -u
PROJ=/home/z/my-project
HB="$PROJ/keepalive.log"
FLAG="$PROJ/.sandbox-heartbeat"

touch "$FLAG"
beat() { echo "[$(TZ='Asia/Shanghai' date +'%F %T %z')] $1" >> "$HB"; }

beat "keepalive started (pid $$, interval 600s)"

while true; do
  touch "$FLAG"

  # -- self-healing: repo blackhornet (re-clone otomatis pasca sandbox reset) --
  if git -C /home/z/blackhornet rev-parse main >/dev/null 2>&1; then
    beat "repo blackhornet OK @ $(git -C /home/z/blackhornet rev-parse --short main 2>/dev/null)"
  else
    beat "repo blackhornet hilang -> re-clone dari GitHub"
    GH2=$(awk 'NR==14{print; exit}' "$PROJ/upload/creds.txt" | tr -d '\r\n ')
    if [ -n "$GH2" ]; then
      rm -rf /home/z/blackhornet
      if timeout 300 git clone --quiet "https://x-access-token:$GH2@github.com/mulkymalikuldhrs/blackhornet.git" /home/z/blackhornet >/dev/null 2>&1; then
        git -C /home/z/blackhornet remote remove origin >/dev/null 2>&1
        beat "repo blackhornet PULIH @ $(git -C /home/z/blackhornet rev-parse --short main 2>/dev/null)"
      else
        beat "re-clone blackhornet GAGAL (network/auth)"
        rm -rf /home/z/blackhornet
      fi
    else
      beat "token GH baris 14 kosong — re-clone dilewati"
    fi
  fi

  # -- watchdog dev server (port 3000) --
  CODE=$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 http://127.0.0.1:3000/ 2>/dev/null || true)
  if [ "$CODE" = "200" ]; then
    beat "dev-server OK (http 200)"
  elif pgrep -f "bun run dev" >/dev/null 2>&1 || pgrep -f "next dev" >/dev/null 2>&1; then
    beat "dev-server http='$CODE' tapi proses dev ada — biarkan (kemungkinan warming up)"
  else
    beat "dev-server DOWN (http='$CODE', tanpa proses) -> restart"
    ( cd "$PROJ" && nohup bun run dev >> "$PROJ/dev.log" 2>&1 & )
    sleep 20
    CODE2=$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 http://127.0.0.1:3000/ 2>/dev/null || true)
    if [ "$CODE2" = "200" ]; then beat "dev-server RECOVERED (http 200)"; else beat "dev-server masih '$CODE2' setelah restart (cek dev.log)"; fi
  fi

  sleep 600
done
