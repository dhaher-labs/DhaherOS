#!/usr/bin/env bash
# Task 20 sub-run — verifikasi auto-restart on crash (dev-server)
# Simulasi: kill penuh proses dev (bash wrapper + next dev + next-server),
# lalu verifikasi supervisor fallback memulihkan http 200 <150 dtk.
# READ-ONLY terhadap /home/z/blackhornet. Tanpa push, tanpa token.

PROJ=/home/z/my-project
STATE="$PROJ/ecosystem_state.json"
URL=http://127.0.0.1:3000/

pre_http=$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 "$URL")
pre_pids=$(pgrep -f "next dev|next-server" | tr '\n' ' ')
SUP=$(python3 -c "import json;print(json.load(open('$STATE'))['supervisor_pid'])" 2>/dev/null)
DAE=$(python3 -c "import json;print(json.load(open('$STATE'))['last_daemon_pid'])" 2>/dev/null)
echo "PRE: http=$pre_http dev_pids=[$pre_pids] supervisor=$SUP daemon=$DAE"

# kill seluruh pohon proses dev (simulasi crash)
for p in $pre_pids; do kill -9 "$p" 2>/dev/null; done
sleep 2
down_pids=$(pgrep -f "next dev|next-server" | tr '\n' ' ')
down_http=$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 "$URL")
echo "DOWN: http=$down_http dev_pids=[$down_pids]"
if [ "$down_http" != "000" ] && [ "$down_http" != "502" ] || [ -n "$down_pids" ]; then
  echo "WARN: dev belum benar-benar mati, tunggu 3 dtk dan cek ulang"
  sleep 3
  down_pids=$(pgrep -f "next dev|next-server" | tr '\n' ' ')
  down_http=$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 "$URL")
  echo "DOWN2: http=$down_http dev_pids=[$down_pids]"
fi

# polling pemulihan (harus dari supervisor/daemon, BUKAN aksi manual)
start=$(date +%s)
recovered=000; elapsed=-1
for i in $(seq 1 30); do
  sleep 5
  recovered=$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 "$URL")
  now=$(date +%s); elapsed=$((now - start))
  if [ "$recovered" = "200" ]; then break; fi
done
echo "RECOVERY: http=$recovered elapsed=${elapsed}s (window 150s)"

post_pids=$(pgrep -f "next dev|next-server" | tr '\n' ' ')
sup_alive=no; kill -0 "$SUP" 2>/dev/null && sup_alive=yes
dae_alive=no; kill -0 "$DAE" 2>/dev/null && dae_alive=yes
echo "POST: dev_pids=[$post_pids] supervisor_alive=$sup_alive daemon_alive=$dae_alive"
cat "$STATE" 2>/dev/null; echo
if [ "$recovered" = "200" ] && [ "$sup_alive" = "yes" ] && [ "$dae_alive" = "yes" ]; then
  echo "RESULT: PASS — dev-server dipulihkan otomatis dalam ${elapsed}s tanpa campur tangan manual"
else
  echo "RESULT: FAIL — perlu investigasi (jangan tutup window sebelum dev pulih)"
fi
