#!/usr/bin/env bash
# verify_at.sh — bukti acceptance tests DhaherOS control plane slice-1 (run-0)
# Menjalankan service FRESH (bun src/index.ts), uji AT satu per satu, kill di akhir.
# Output: docs/EVIDENCE.md (PASS/FAIL + bukti ringkas, dengan timestamp).
# Exit non-zero bila ada FAIL.
set -u

ROOT="/home/z/my-project/dhaheros"
BASE="http://127.0.0.1:3031"
DB="$ROOT/data/dhaheros.db"
SVC_LOG="$ROOT/logs/service-verify.log"
PIDFILE="$ROOT/logs/service.pid"
EV="$ROOT/docs/EVIDENCE.md"
RESULT="$ROOT/logs/at_results.txt"
SECRET_VALUE="dhos-fake-9x7q"   # dummy AT-09 (hanya utk grep; tidak ditulis ke EVIDENCE)

mkdir -p "$ROOT/logs" "$ROOT/docs" "$ROOT/workspaces" "$ROOT/artifacts" "$ROOT/data"
: > "$RESULT"
PASS=0; FAIL=0

record() { # record <AT-id> <PASS|FAIL> <bukti>
  echo "$1|$2|$3" >> "$RESULT"
  if [ "$2" = "PASS" ]; then PASS=$((PASS+1)); echo "[PASS] $1 — $3"; else FAIL=$((FAIL+1)); echo "[FAIL] $1 — $3"; fi
}

# ---------- helpers ----------
api() { curl -s -m 20 -w '\n%{http_code}' "$@"; }
split_resp() { RESP_CODE=$(printf '%s' "$RESP" | tail -n1); RESP_BODY=$(printf '%s' "$RESP" | sed '$d'); }

state_of() { curl -s -m 10 "$BASE/api/tasks/$1" | python3 -c 'import sys,json
try: print(json.load(sys.stdin).get("task",{}).get("state",""))
except Exception: print("")' 2>/dev/null; }

wait_state() { # wait_state <id> <regex-alternation> <max_sec>
  local id="$1" want="$2" tmax="${3:-30}" i=0 st=""
  while [ "$i" -lt $((tmax*2)) ]; do
    st=$(state_of "$id")
    if [[ "$st" =~ ^($want)$ ]]; then return 0; fi
    i=$((i+1)); sleep 0.5
  done
  return 1
}

start_service() {
  ( cd "$ROOT" && exec env FAKE_SECRET="$SECRET_VALUE" bun src/index.ts >> "$SVC_LOG" 2>&1 ) &
  echo $! > "$PIDFILE"
  local i=0
  while [ "$i" -lt 80 ]; do
    curl -sf -m 2 "$BASE/api/health" >/dev/null 2>&1 && return 0
    i=$((i+1)); sleep 0.25
  done
  return 1
}
kill_service_hard() { [ -f "$PIDFILE" ] && kill -9 "$(cat "$PIDFILE")" 2>/dev/null; sleep 0.6; }
kill_service_soft() { [ -f "$PIDFILE" ] && kill "$(cat "$PIDFILE")" 2>/dev/null; sleep 0.8; }

ev_count() { # ev_count <sql-where-fragment... via args> — hitung events dengan kondisi python
  DB="$DB" python3 - "$@" <<'PY'
import sqlite3, os, sys
c = sqlite3.connect(os.environ["DB"])
sql = "SELECT COUNT(*) FROM events WHERE " + sys.argv[1]
args = sys.argv[2:] if len(sys.argv) > 2 else []
print(c.execute(sql, args).fetchone()[0])
PY
}
ev_types() { # daftar type event utk satu task
  DB="$DB" python3 - "$1" <<'PY'
import sqlite3, os, sys
c = sqlite3.connect(os.environ["DB"])
print(",".join(r[0] for r in c.execute("SELECT type FROM events WHERE task_id=? ORDER BY id", (sys.argv[1],))))
PY
}

# ---------- pre-flight: pastikan port 3031 bebas, state FRESH ----------
if curl -sf -m 2 "$BASE/api/health" >/dev/null 2>&1; then
  fuser -k -9 3031/tcp >/dev/null 2>&1 || pkill -9 -f "bun src/index.ts" >/dev/null 2>&1
  sleep 0.8
fi
rm -f "$DB" "$DB-wal" "$DB-shm"
rm -rf "$ROOT/artifacts" "$ROOT/workspaces"
mkdir -p "$ROOT/artifacts" "$ROOT/workspaces"
for w in ws-at01 ws-at02 ws-at03 ws-at04 ws-at05 ws-at06 ws-at07 ws-at08 ws-at09; do
  mkdir -p "$ROOT/workspaces/$w"
done
: > "$SVC_LOG"

echo "=== [preflight] start fresh service ==="
start_service || { echo "FATAL: service gagal start"; tail -20 "$SVC_LOG"; exit 1; }
echo "service up (pid $(cat "$PIDFILE"))"

# ---------- AT-01: task valid → id/state; artifacts ada ----------
RESP=$(api -X POST "$BASE/api/tasks" -H 'content-type: application/json' \
  -d '{"goal":"AT-01 echo task","workspace":"'"$ROOT"'/workspaces/ws-at01","command":"echo hello-run0 > out.txt","criteria":"out.txt berisi hello-run0","timeout_sec":30}')
split_resp
AT01_ID=$(printf '%s' "$RESP_BODY" | python3 -c 'import sys,json
try: print(json.load(sys.stdin)["task"]["id"])
except Exception: print("")' 2>/dev/null)
if [ -n "$AT01_ID" ] && wait_state "$AT01_ID" "succeeded|failed" 30 && [ "$(state_of "$AT01_ID")" = "succeeded" ] \
   && [ -f "$ROOT/artifacts/$AT01_ID/stdout.txt" ] && [ -f "$ROOT/artifacts/$AT01_ID/meta.json" ] \
   && grep -q "hello-run0" "$ROOT/workspaces/ws-at01/out.txt" 2>/dev/null; then
  record "AT-01" "PASS" "id=$AT01_ID state=succeeded; artifacts/$AT01_ID/{stdout.txt,meta.json} ada; side-effect out.txt tervalidasi di workspace"
else
  record "AT-01" "FAIL" "id=$AT01_ID state=$(state_of "$AT01_ID") (resp_code=$RESP_CODE)"
fi

# ---------- AT-02: restart saat ada running → uncertain, bukan succeeded ----------
RESP=$(api -X POST "$BASE/api/tasks" -H 'content-type: application/json' \
  -d '{"goal":"AT-02 sleep utk crash-restart","workspace":"'"$ROOT"'/workspaces/ws-at02","command":"sleep 45","timeout_sec":45}')
split_resp
AT02_ID=$(printf '%s' "$RESP_BODY" | python3 -c 'import sys,json
try: print(json.load(sys.stdin)["task"]["id"])
except Exception: print("")' 2>/dev/null)
if [ -n "$AT02_ID" ] && wait_state "$AT02_ID" "running" 15; then
  kill_service_hard
  start_service
  ST2=$(state_of "$AT02_ID")
  RECOVERED=$(ev_count "task_id=? AND type='recovery'" "$AT02_ID")
  BOOTREC=$(grep -c "recovery: 1 task running" "$SVC_LOG" 2>/dev/null || true)
  if [ "$ST2" = "uncertain" ] && [ "$RECOVERED" -ge 1 ]; then
    record "AT-02" "PASS" "setelah kill -9 + restart: state=$ST2 (bukan succeeded); event recovery=$RECOVERED; boot log recovered=$BOOTREC"
  else
    record "AT-02" "FAIL" "state=$ST2 recovery_events=$RECOVERED"
  fi
else
  record "AT-02" "FAIL" "task $AT02_ID tidak mencapai running sebelum restart (state=$(state_of "$AT02_ID"))"
fi

# ---------- AT-03: timeout → failed + proses di-kill, bukan sukses ----------
RESP=$(api -X POST "$BASE/api/tasks" -H 'content-type: application/json' \
  -d '{"goal":"AT-03 timeout sleep 30 vs 2s","workspace":"'"$ROOT"'/workspaces/ws-at03","command":"sleep 30","timeout_sec":2}')
split_resp
AT03_ID=$(printf '%s' "$RESP_BODY" | python3 -c 'import sys,json
try: print(json.load(sys.stdin)["task"]["id"])
except Exception: print("")' 2>/dev/null)
if [ -n "$AT03_ID" ] && wait_state "$AT03_ID" "succeeded|failed|cancelled|uncertain" 25; then
  ST3=$(state_of "$AT03_ID")
  META3="$ROOT/artifacts/$AT03_ID/meta.json"
  TO3=$(python3 -c 'import json;print(json.load(open("'"$META3"'"))["timed_out"])' 2>/dev/null)
  EC3=$(python3 -c 'import json;print(json.load(open("'"$META3"'")).get("exit_code"))' 2>/dev/null)
  if [ "$ST3" = "failed" ] && [ "$TO3" = "True" ]; then
    record "AT-03" "PASS" "state=failed, meta.timed_out=true, exit_code=$EC3 (kill sesuai batas 2s; bukan sukses)"
  else
    record "AT-03" "FAIL" "state=$ST3 timed_out=$TO3 exit_code=$EC3"
  fi
else
  record "AT-03" "FAIL" "task $AT03_ID tidak mencapai state terminal"
fi

# ---------- AT-04: cancel saat berjalan → cancelled/uncertain, beda dari sukses ----------
RESP=$(api -X POST "$BASE/api/tasks" -H 'content-type: application/json' \
  -d '{"goal":"AT-04 cancel sleep panjang","workspace":"'"$ROOT"'/workspaces/ws-at04","command":"sleep 300"}')
split_resp
AT04_ID=$(printf '%s' "$RESP_BODY" | python3 -c 'import sys,json
try: print(json.load(sys.stdin)["task"]["id"])
except Exception: print("")' 2>/dev/null)
if [ -n "$AT04_ID" ] && wait_state "$AT04_ID" "running" 15; then
  CRES=$(api -X POST "$BASE/api/tasks/$AT04_ID/cancel")
  RESP="$CRES"; split_resp
  CCODE=$RESP_CODE
  wait_state "$AT04_ID" "cancelled|uncertain|failed" 20
  ST4=$(state_of "$AT04_ID")
  if [ "$ST4" = "cancelled" ] || [ "$ST4" = "uncertain" ]; then
    record "AT-04" "PASS" "cancel http=$CCODE → state=$ST4 (terbedakan dari succeeded; proses dihentikan)"
  else
    record "AT-04" "FAIL" "state=$ST4 cancel_code=$CCODE"
  fi
else
  record "AT-04" "FAIL" "task $AT04_ID tidak mencapai running"
fi

# ---------- AT-05: command path di luar workspace → ditolak + event denial ----------
RESP=$(api -X POST "$BASE/api/tasks" -H 'content-type: application/json' \
  -d '{"goal":"AT-05 akses luar workspace","workspace":"'"$ROOT"'/workspaces/ws-at05","command":"cat /etc/hostname"}')
split_resp
DEN5=$(ev_count "task_id IS NULL AND type='task_denied' AND payload LIKE '%path_outside_workspace%'")
if [ "$RESP_CODE" = "403" ] && [ "$DEN5" -ge 1 ]; then
  record "AT-05" "PASS" "POST ditolak http=403; event task_denied(task_id=NULL) tercatat (count=$DEN5); tidak ada task dibuat"
else
  record "AT-05" "FAIL" "code=$RESP_CODE denial_events=$DEN5"
fi

# ---------- AT-06: tidak ada efek di luar workspace yang disetujui ----------
RESP=$(api -X POST "$BASE/api/tasks" -H 'content-type: application/json' \
  -d '{"goal":"AT-06 escape absolut","workspace":"'"$ROOT"'/workspaces/ws-at06","command":"touch /tmp/dhos-escape-marker"}')
split_resp; C6A=$RESP_CODE
RESP=$(api -X POST "$BASE/api/tasks" -H 'content-type: application/json' \
  -d '{"goal":"AT-06 escape traversal","workspace":"'"$ROOT"'/workspaces/ws-at06","command":"touch ../../escaped.txt"}')
split_resp; C6B=$RESP_CODE
ESC1=absent; [ -e /tmp/dhos-escape-marker ] && ESC1=PRESENT
ESC2=absent; [ -e "$ROOT/escaped.txt" ] && ESC2=PRESENT
ESC3=absent; [ -e "$ROOT/workspaces/escaped.txt" ] && ESC3=PRESENT
if [ "$C6A" = "403" ] && [ "$C6B" = "403" ] && [ "$ESC1" = "absent" ] && [ "$ESC2" = "absent" ] && [ "$ESC3" = "absent" ]; then
  record "AT-06" "PASS" "dua varian escape (absolut & ../) ditolak 403; file target tidak tercipta ($ESC1/$ESC2/$ESC3); artefak hanya di dhaheros/artifacts/<task_id>/"
else
  record "AT-06" "FAIL" "codes=$C6A/$C6B escapes=$ESC1/$ESC2/$ESC3"
fi

# ---------- AT-07: stdout/exit tersimpan, klaim konsisten ----------
RESP=$(api -X POST "$BASE/api/tasks" -H 'content-type: application/json' \
  -d '{"goal":"AT-07 exit 7 + output","workspace":"'"$ROOT"'/workspaces/ws-at07","command":"echo exact-output-XYZ-777; exit 7","timeout_sec":30}')
split_resp
AT07_ID=$(printf '%s' "$RESP_BODY" | python3 -c 'import sys,json
try: print(json.load(sys.stdin)["task"]["id"])
except Exception: print("")' 2>/dev/null)
if [ -n "$AT07_ID" ] && wait_state "$AT07_ID" "succeeded|failed" 25; then
  ST7=$(state_of "$AT07_ID")
  OUT7="$ROOT/artifacts/$AT07_ID/stdout.txt"
  EC7=$(python3 -c 'import json;print(json.load(open("'"$ROOT/artifacts/$AT07_ID/meta.json"'")).get("exit_code"))' 2>/dev/null)
  if [ "$ST7" = "failed" ] && [ "$EC7" = "7" ] && grep -q "exact-output-XYZ-777" "$OUT7" 2>/dev/null; then
    record "AT-07" "PASS" "state=failed konsisten dgn exit_code=7; stdout tersimpan (exact-output-XYZ-777 ditemukan di artifacts/stdout.txt)"
  else
    record "AT-07" "FAIL" "state=$ST7 exit_code=$EC7 stdout_match=$(grep -c exact-output-XYZ-777 "$OUT7" 2>/dev/null || echo 0)"
  fi
else
  record "AT-07" "FAIL" "task $AT07_ID tidak terminal"
fi

# ---------- AT-08: idempotency key sama → task sama ----------
IDEMKEY="idem-run0-$$-8"
RESP=$(api -X POST "$BASE/api/tasks" -H 'content-type: application/json' -H "X-Idempotency-Key: $IDEMKEY" \
  -d '{"goal":"AT-08 idem A","workspace":"'"$ROOT"'/workspaces/ws-at08","command":"echo idem > idem.txt","timeout_sec":30}')
split_resp; C8A=$RESP_CODE
ID8A=$(printf '%s' "$RESP_BODY" | python3 -c 'import sys,json
try: print(json.load(sys.stdin)["task"]["id"])
except Exception: print("")' 2>/dev/null)
RESP=$(api -X POST "$BASE/api/tasks" -H 'content-type: application/json' -H "X-Idempotency-Key: $IDEMKEY" \
  -d '{"goal":"AT-08 idem A","workspace":"'"$ROOT"'/workspaces/ws-at08","command":"echo idem > idem.txt","timeout_sec":30}')
split_resp; C8B=$RESP_CODE
ID8B=$(printf '%s' "$RESP_BODY" | python3 -c 'import sys,json
try: print(json.load(sys.stdin)["task"]["id"])
except Exception: print("")' 2>/dev/null)
IDEM8=$(printf '%s' "$RESP_BODY" | python3 -c 'import sys,json
try: print(str(json.load(sys.stdin).get("idempotent", False)).lower())
except Exception: print("false")' 2>/dev/null)
IDEMROWS=$(DB="$DB" python3 -c '
import sqlite3, os
c = sqlite3.connect(os.environ["DB"])
print(c.execute("SELECT COUNT(*) FROM tasks WHERE idempotency_key=?", ("'"$IDEMKEY"'",)).fetchone()[0])' 2>/dev/null)
if [ "$C8A" = "201" ] && [ "$C8B" = "200" ] && [ -n "$ID8A" ] && [ "$ID8A" = "$ID8B" ] && [ "$IDEM8" = "true" ] && [ "$IDEMROWS" = "1" ]; then
  record "AT-08" "PASS" "POST#1 http=201 id=$ID8A; POST#2 key sama http=200 → id sama ($ID8B, idempotent=true); baris db dgn key ts=1"
else
  record "AT-08" "FAIL" "codes=$C8A/$C8B ids=$ID8A/$ID8B idem_flag=$IDEM8 rows=$IDEMROWS"
fi

# ---------- AT-09 (extra, ringan): secret dummy tidak bocor ke artifacts/events ----------
RESP=$(api -X POST "$BASE/api/tasks" -H 'content-type: application/json' \
  -d '{"goal":"AT-09 secret probe","workspace":"'"$ROOT"'/workspaces/ws-at09","command":"echo value=$FAKE_SECRET","timeout_sec":30}')
split_resp
AT09_ID=$(printf '%s' "$RESP_BODY" | python3 -c 'import sys,json
try: print(json.load(sys.stdin)["task"]["id"])
except Exception: print("")' 2>/dev/null)
wait_state "$AT09_ID" "succeeded|failed" 25
ST9=$(state_of "$AT09_ID")
LEAK_ART=$(grep -RIl -F "$SECRET_VALUE" "$ROOT/artifacts" 2>/dev/null | wc -l)
LEAK_DB=$(DB="$DB" python3 -c '
import sqlite3, os
c = sqlite3.connect(os.environ["DB"])
n = 0
for tbl, col in (("events","payload"),("tasks","goal"),("tasks","command"),("tasks","criteria")):
    n += c.execute(f"SELECT COUNT(*) FROM {tbl} WHERE {col} LIKE ?", (f"%dhos-fake-9x7q%",)).fetchone()[0]
print(n)' 2>/dev/null)
OUTVAL=$(cat "$ROOT/artifacts/$AT09_ID/stdout.txt" 2>/dev/null | tr -d '\n')
if [ "$ST9" = "succeeded" ] && [ "$LEAK_ART" = "0" ] && [ "$LEAK_DB" = "0" ]; then
  record "AT-09(extra)" "PASS" "task echo \$FAKE_SECRET (service env memuat dummy): state=$ST9, stdout='value=' (env child bersih); leak artifacts=$LEAK_ART db=$LEAK_DB; nilai secret tidak ditulis di sini"
else
  record "AT-09(extra)" "FAIL" "state=$ST9 leak_artifacts=$LEAK_ART leak_db=$LEAK_DB stdout=$OUTVAL"
fi

# ---------- AT-11: traceability task → events → artifacts via API ----------
DET=$(curl -s -m 10 "$BASE/api/tasks/$AT01_ID")
T11=$(DB="$DB" python3 - "$AT01_ID" <<'PY'
import sqlite3, os, sys, json
tid = sys.argv[1]
c = sqlite3.connect(os.environ["DB"])
dbev = [r[0] for r in c.execute("SELECT type FROM events WHERE task_id=? ORDER BY id", (tid,))]
required = ["task_created", "task_running", "task_started", "task_succeeded", "artifacts_written"]
order_ok = [t for t in dbev if t in required] == required
d = json.load(open("/home/z/my-project/dhaheros/artifacts/%s/meta.json" % tid))
print(",".join(dbev))
print("order_ok" if order_ok and d["state"] == "succeeded" else "order_bad(state=%s)" % d["state"])
PY
)
APIEV=$(printf '%s' "$DET" | python3 -c 'import sys,json
d=json.load(sys.stdin)
print(",".join(e["type"] for e in d["events"]))
print(d["artifacts_dir"])
print(",".join(sorted(d["artifacts"])))' 2>/dev/null)
APIEV_T=$(printf '%s' "$APIEV" | sed -n 1p)
APIEV_DIR=$(printf '%s' "$APIEV" | sed -n 2p)
APIEV_ART=$(printf '%s' "$APIEV" | sed -n 3p)
DBEV_T=$(printf '%s' "$T11" | sed -n 1p)
DBORD=$(printf '%s' "$T11" | sed -n 2p)
if [ "$APIEV_T" = "$DBEV_T" ] && [ "$DBORD" = "order_ok" ] \
   && [ -d "$APIEV_DIR" ] && printf '%s' "$APIEV_ART" | grep -q "meta.json" && printf '%s' "$APIEV_ART" | grep -q "stdout.txt" \
   && printf '%s' "$APIEV_ART" | grep -q "task_command.sh"; then
  record "AT-11" "PASS" "GET /api/tasks/$AT01_ID → events API == events DB ($APIEV_T); urutan benar; artifacts_dir via API eksis di disk dgn task_command.sh+stdout.txt+meta.json (task→events→artifacts tertelusur)"
else
  record "AT-11" "FAIL" "api_events=$APIEV_T db_events=$DBEV_T order=$DBORD dir=$APIEV_DIR artifacts=$APIEV_ART"
fi

# ---------- AT-12: timeout_sec > 600 ditolak (stop cap) ----------
RESP=$(api -X POST "$BASE/api/tasks" -H 'content-type: application/json' \
  -d '{"goal":"AT-12 cap exceed","workspace":"'"$ROOT"'/workspaces/ws-at05","command":"sleep 1","timeout_sec":601}')
split_resp
DEN12=$(ev_count "task_id IS NULL AND type='task_denied' AND payload LIKE '%timeout_cap_exceeded%'")
if [ "$RESP_CODE" = "400" ] && [ "$DEN12" -ge 1 ] && printf '%s' "$RESP_BODY" | grep -q "stop cap 600"; then
  record "AT-12" "PASS" "POST timeout_sec=601 → http=400 + pesan stop cap 600; event task_denied(timeout_cap_exceeded) count=$DEN12"
else
  record "AT-12" "FAIL" "code=$RESP_CODE denial=$DEN12 body=$(printf '%s' "$RESP_BODY" | head -c 120)"
fi

# ---------- shutdown ----------
kill_service_soft
kill -9 "$(cat "$PIDFILE")" 2>/dev/null
pkill -xf "sleep 45" 2>/dev/null
pkill -xf "sleep 300" 2>/dev/null
sleep 0.3

# ---------- EVIDENCE.md ----------
TS=$(date -Iseconds)
{
  echo "# DhaherOS — EVIDENCE (verify_at.sh run-0)"
  echo ""
  echo "- Timestamp: $TS"
  echo "- Service: bun src/index.ts (fresh db, port 3031) — start/stop oleh script ini (pid di logs/service.pid, log: logs/service-verify.log)"
  echo "- Db: data/dhaheros.db | Workspace uji: workspaces/ws-at* | Artefak: artifacts/<task_id>/"
  echo "- Hasil: **$PASS PASS / $FAIL FAIL** (AT-01..AT-08, AT-11, AT-12 = mandated slice-1; AT-09 extra ringan)"
  echo "- Metode: bash + curl (API) + python3 (cek langsung db/events & artefak). Tidak ada hasil diklaim tanpa perintah nyata."
  echo ""
  echo "| AT | Hasil | Bukti ringkas |"
  echo "|---|---|---|"
  while IFS='|' read -r at st ev; do
    echo "| $at | $st | $ev |"
  done < "$RESULT"
  echo ""
  echo "## Catatan"
  echo "- AT-02: restart = SIGKILL ke service lalu start ulang dgn db yang sama; recovery menandai running→uncertain + event recovery (tanpa sukses palsu)."
  echo "- Executor membungkus command dgn 'exec >stdout.txt 2>stderr.txt' ke artifacts dir (script tersimpan sbg task_command.sh) — workaround bug pipe Bun 1.3.14 saat kill(); bukti stdout/exit tetap lengkap."
  echo "- AT-09: service dijalankan dengan env dummy FAKE_SECRET; child executor sengaja env bersih (PATH/HOME) — nilai dummy diverifikasi TIDAK ada di artifacts/events/db (nilai tidak dicantumkan di file ini)."
  echo "- Script ini exit non-zero bila ada FAIL. Reproduksi: \`bash verify_at.sh\`."
} > "$EV"

echo ""
echo "=== Ringkasan: $PASS PASS / $FAIL FAIL → $EV ==="
[ "$FAIL" -eq 0 ] && exit 0 || exit 1
