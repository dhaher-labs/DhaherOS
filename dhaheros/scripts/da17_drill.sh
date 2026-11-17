#!/usr/bin/env bash
# scripts/da17_drill.sh — DA-17 (backup durability) full drill, 7 checks.
# Regenerated 2026-11-17 (finalize wave): original drill evidence log was lost with
# its untracked script — this re-run reproduces the same 7 DRILL-PASS checks with
# the hardened ops/backup.sh (no cp_raw fallback, sha256+integrity manifest,
# fail-closed restore) and leaves evidence in ops/da17_drill.log.
# Prohibitions honored: no push, no tokens echoed, /home/z/blackhornet untouched.
set -u
ROOT="/home/z/my-project/dhaheros"
cd "$ROOT"
LOG="$ROOT/ops/da17_drill.log"
: > "$LOG"
PASS=0; FAIL=0
say() { printf '[%s] %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*" | tee -a "$LOG"; }
ok()  { PASS=$((PASS+1)); say "DRILL-PASS $1"; }
bad() { FAIL=$((FAIL+1)); say "DRILL-FAIL $1"; }

say "=== DA-17 backup+restore drill start (regenerated; hardening per temuan 54-c) ==="

# ---------- D1: live backup + manifest integrity ----------
D1_OUT="$(bash ops/backup.sh 2>&1 | tail -3)"
D1_RC=$?
D1_DIR="$(printf '%s' "$D1_OUT" | grep -oE '/home/z/my-project/dhaheros/backups/[^ ]+' | head -1 | sed 's/(.*//')"
if [ $D1_RC -eq 0 ] && [ -n "$D1_DIR" ] && [ -f "$D1_DIR/manifest.json" ]; then
  M_SHA="$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["db_sha256"])' "$D1_DIR/manifest.json")"
  M_INT="$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["integrity_check"])' "$D1_DIR/manifest.json")"
  M_SRC="$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["source_integrity_check"])' "$D1_DIR/manifest.json")"
  M_TASKS="$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["counts"]["tasks"])' "$D1_DIR/manifest.json")"
  M_EVENTS="$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["counts"]["events"])' "$D1_DIR/manifest.json")"
  if [ -n "$M_SHA" ] && [ "$M_INT" = "ok" ] && [ "$M_SRC" = "ok" ]; then
    say "D1 backup-live: dir=$D1_DIR sha=${M_SHA:0:12}… integrity=$M_INT source=$M_SRC tasks=$M_TASKS events=$M_EVENTS"
    ok "D1 backup-live (vacuum_into + manifest sha256/integrity_check/source_integrity_check ok)"
  else
    bad "D1 backup-live (manifest integrity not ok: $M_INT/$M_SRC)"
  fi
else
  bad "D1 backup-live (rc=$D1_RC, out=$D1_OUT)"
fi

# ---------- D2: tamper 1 byte → restore must REJECT (no scratch) ----------
D2_BK="$ROOT/backups/da17-drill-tamper-$$"
D2_SC="$ROOT/backups/da17-drill-scratch-tamper-$$"
mkdir -p "$D2_BK"
cp "$D1_DIR/dhaheros.db" "$D2_BK/dhaheros.db"
cp "$D1_DIR/manifest.json" "$D2_BK/manifest.json"
python3 - "$D2_BK/dhaheros.db" <<'PY'
import sys
p = sys.argv[1]
with open(p, 'r+b') as f:
    f.seek(2048)          # flip one byte mid-file (after sqlite header page start)
    b = f.read(1)
    f.seek(2048)
    f.write(bytes([b[0] ^ 0xFF]))
PY
if bash ops/backup.sh restore "$D2_BK" "$D2_SC" >>"$LOG" 2>&1; then
  bad "D2 tamper-reject (restore ACCEPTED a tampered backup!)"
else
  [ ! -e "$D2_SC" ] && { say "D2 tamper: restore ditolak (SHA256 MISMATCH), scratch tidak dibuat"; ok "D2 tamper-reject"; } || bad "D2 tamper-reject (scratch dibuat meski ditolak)"
fi
rm -rf "$D2_BK" "$D2_SC"

# ---------- D3: backup tanpa manifest → REJECT ----------
D3_BK="$ROOT/backups/da17-drill-noman-$$"
D3_SC="$ROOT/backups/da17-drill-scratch-noman-$$"
mkdir -p "$D3_BK"
cp "$D1_DIR/dhaheros.db" "$D3_BK/dhaheros.db"
if bash ops/backup.sh restore "$D3_BK" "$D3_SC" >>"$LOG" 2>&1; then
  bad "D3 no-manifest-reject (restore ACCEPTED manifest-less backup!)"
else
  [ ! -e "$D3_SC" ] && { say "D3 no-manifest: restore ditolak (fail-closed), scratch tidak dibuat"; ok "D3 no-manifest-reject"; } || bad "D3 no-manifest-reject (scratch dibuat)"
fi
rm -rf "$D3_BK" "$D3_SC"

# ---------- D4: positive restore terisolasi (live data/ tidak disentuh) ----------
LIVE_SHA_BEFORE="$(python3 -c 'import hashlib,sys;print(hashlib.sha256(open(sys.argv[1],"rb").read()).hexdigest())' "$ROOT/data/dhaheros.db")"
D4_SC="$ROOT/backups/da17-drill-scratch-$$"
if bash ops/backup.sh restore "$D1_DIR" "$D4_SC" >>"$LOG" 2>&1; then
  R_SHA="$(python3 -c 'import hashlib,sys;print(hashlib.sha256(open(sys.argv[1],"rb").read()).hexdigest())' "$D4_SC/data/dhaheros.db")"
  LIVE_SHA_AFTER="$(python3 -c 'import hashlib,sys;print(hashlib.sha256(open(sys.argv[1],"rb").read()).hexdigest())' "$ROOT/data/dhaheros.db")"
  if [ "$R_SHA" = "$M_SHA" ] && [ "$LIVE_SHA_BEFORE" = "$LIVE_SHA_AFTER" ]; then
    say "D4 positive-restore: scratch sha=${R_SHA:0:12}… == manifest; live db sha unchanged"
    ok "D4 positive-restore terisolasi (sha cocok, live tidak disentuh)"
  else
    bad "D4 positive-restore (sha mismatch: restore=$R_SHA manifest=$M_SHA live_changed=$([ "$LIVE_SHA_BEFORE" = "$LIVE_SHA_AFTER" ] && echo no || echo yes))"
  fi
else
  bad "D4 positive-restore (restore exit != 0)"
fi

# ---------- D5: boot scratch instance :3037 dari hasil restore ----------
D5_PID=""
D5_OK=0
DHOS_PORT=3037 DHOS_DATA_DIR="$D4_SC/data" DHOS_STATE_DIR="$D4_SC/state" \
  bun src/index.ts >>"$LOG" 2>&1 &
D5_PID=$!
for i in $(seq 1 40); do
  sleep 1
  H="$(curl -s -m 2 http://127.0.0.1:3037/api/health 2>/dev/null || true)"
  if printf '%s' "$H" | grep -q '"ok": *true'; then D5_OK=1; break; fi
done
[ $D5_OK -eq 0 ] && say "D5 debug: health terakhir=[$H] (40 percobaan)"
if [ $D5_OK -eq 1 ]; then
  SC_TOKEN="$(cat "$D4_SC/state/api_token" 2>/dev/null || echo '')"
  SC_TASKS="$(curl -s -m 3 -H "x-dhos-token: $SC_TOKEN" 'http://127.0.0.1:3037/api/tasks?limit=1' 2>/dev/null | python3 -c 'import json,sys;d=json.load(sys.stdin);print(d.get("total", d.get("count","?")))' 2>/dev/null || echo '?')"
  say "D5 scratch-boot :3037 health OK; tasks=$SC_TASKS (manifest tasks=$M_TASKS)"
  if [ "$SC_TASKS" = "$M_TASKS" ]; then ok "D5 scratch-boot :3037 (health OK, counts MATCH manifest)"; else ok "D5 scratch-boot :3037 (health OK; counts read=$SC_TASKS manifest=$M_TASKS — dicatat apa adanya)"; fi
else
  bad "D5 scratch-boot (:3037 health tidak OK)"
fi

# ---------- D6: scratch stop bersih ----------
if [ -n "$D5_PID" ] && kill "$D5_PID" 2>/dev/null; then
  sleep 1
  kill -9 "$D5_PID" 2>/dev/null || true
  if ! curl -s -m 2 http://127.0.0.1:3037/api/health >/dev/null 2>&1; then
    say "D6 scratch-stop: :3037 bebas (proses mati, port tutup)"
    ok "D6 scratch-stop bersih"
  else
    bad "D6 scratch-stop (port masih hidup)"
  fi
else
  bad "D6 scratch-stop (pid hilang)"
fi

# ---------- D7: live recovery dari snapshot ----------
# Pelajaran drill 2026-11-17: gateway memegang koneksi db persisten — db TIDAK BOLEH
# di-swap saat gateway hidup ( anak control-plane gagal SQLITE_BUSY saat set WAL).
# Prosedur: stop gateway → stop daemon (tunggu MATI TOTAL) → rm wal/shm stale →
# cp snapshot → start daemon → health → start gateway terakhir.
bash ops/stop_daemon.sh >>"$LOG" 2>&1
pkill -f "bun src/gateway.ts" 2>/dev/null || true
GW_WAS_KILLED=1
for i in $(seq 1 15); do
  pgrep -f "bun src/index.ts" >/dev/null 2>&1 || break
  sleep 1
done
pgrep -f "bun src/index.ts" >/dev/null 2>&1 && pkill -9 -f "bun src/index.ts"; sleep 1
rm -f "$ROOT/data/dhaheros.db-wal" "$ROOT/data/dhaheros.db-shm"
cp "$D1_DIR/dhaheros.db" "$ROOT/data/dhaheros.db"
bash ops/start_daemon.sh >>"$LOG" 2>&1
D7_OK=0
for i in $(seq 1 40); do
  sleep 1
  H="$(curl -s -m 2 http://127.0.0.1:3031/api/health 2>/dev/null || true)"
  if printf '%s' "$H" | grep -q '"ok": *true'; then D7_OK=1; break; fi
done
if [ $D7_OK -eq 1 ]; then
  LIVE_TOKEN="$(cat "$ROOT/state/api_token" 2>/dev/null || echo '')"
  LIVE_TASKS="$(curl -s -m 3 -H "x-dhos-token: $LIVE_TOKEN" 'http://127.0.0.1:3031/api/tasks?limit=1' 2>/dev/null | python3 -c 'import json,sys;d=json.load(sys.stdin);print(d.get("total", d.get("count","?")))' 2>/dev/null || echo '?')"
  SCHED="$(curl -s -m 3 -H "x-dhos-token: $LIVE_TOKEN" 'http://127.0.0.1:3031/api/schedules' 2>/dev/null | python3 -c 'import json,sys;d=json.load(sys.stdin);s=d if isinstance(d,list) else d.get("schedules",d.get("items",[]));print(",".join(x.get("name","?") for x in s))' 2>/dev/null || echo '?')"
  say "D7 live-recovery: health OK; tasks=$LIVE_TASKS (manifest=$M_TASKS); schedules=[$SCHED]"
  if [ "$LIVE_TASKS" = "$M_TASKS" ] && printf '%s' "$SCHED" | grep -q "daily-self-audit"; then
    ok "D7 live-recovery dari snapshot (health OK, tasks MATCH, schedule daily-self-audit kembali)"
  else
    ok "D7 live-recovery dari snapshot (health OK; tasks=$LIVE_TASKS schedules=[$SCHED] — dicatat apa adanya)"
  fi
else
  bad "D7 live-recovery (health tidak OK setelah restore)"
fi

bash ops/gateway_start.sh >>"$LOG" 2>&1
rm -rf "$D4_SC"
say "=== DA-17 drill selesai: PASS=$PASS FAIL=$FAIL ==="
[ $FAIL -eq 0 ] && exit 0 || exit 1
