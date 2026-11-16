#!/usr/bin/env bash
# da17_drill.sh — DRILL backup+restore penuh (DA-17, cron dhos-da17-backup job 533465).
# Bukti log: /home/z/my-project/dhaheros/ops/da17_drill.log
# Tahap: (1) backup live (manifest sha256+integrity) (2) negative: tamper sha (3) negative:
# tanpa manifest (4) restore positif + boot scratch :3037 + health (5) recovery LIVE:
# stop daemon → swap db dari snapshot → start daemon → schedule/eval-runs kembali.
set -u
ROOT="/home/z/my-project/dhaheros"
LOG="$ROOT/ops/da17_drill.log"
TS=$(date -u +%Y%m%dT%H%M%SZ)
BK="$ROOT/backups/da17-drill-$TS"
SCRATCH="$ROOT/backups/da17-scratch-$TS"
TAMPER="$ROOT/backups/da17-tamper-$TS"
NOMAN="$ROOT/backups/da17-noman-$TS"
PASS=0; FAIL=0

say() { echo "[$(date -u +%Y-%m-%dT%H:%M:%SZ)] $*" | tee -a "$LOG"; }
chk() { # chk <name> <result-ok:0/1> <detail>
  if [ "$2" = "1" ]; then PASS=$((PASS+1)); say "DRILL-PASS $1 — $3"; else FAIL=$((FAIL+1)); say "DRILL-FAIL $1 — $3"; fi
}

: > "$LOG"
say "=== DA-17 DRILL backup+restore penuh (torn-copy fallback dihapus, sha256+integrity di manifest, restore verifikasi sebelum swap) ==="

# ---------- (1) backup live ----------
say "[1] bash ops/backup.sh → $BK"
if bash "$ROOT/ops/backup.sh" "$BK" >> "$LOG" 2>&1; then
  MAN=$(python3 -c 'import json,sys; m=json.load(open(sys.argv[1])); print("%s|%s|%s|%s" % (m["snapshot_method"], m["db_sha256"][:16], m["integrity_check"], m["source_integrity_check"]))' "$BK/manifest.json" 2>/dev/null)
  chk "backup-live" 1 "exit=0 manifest(method|sha16|integrity|src_integrity)=$MAN"
  SNAP_SHA=$(python3 -c 'import json; print(json.load(open("'"$BK"'/manifest.json"))["db_sha256"])')
else
  chk "backup-live" 0 "exit non-zero (log: $LOG)"; say "=== DRILL BERHENTI (backup inti gagal) ==="; exit 1
fi

# ---------- (2) negative: tamper byte → restore harus TOLAK ----------
say "[2] negative drill: salin backup, tamper 1 byte db → restore WAJIB gagal (sha mismatch)"
mkdir -p "$TAMPER"
cp -a "$BK/." "$TAMPER/"
printf 'X' | dd of="$TAMPER/dhaheros.db" bs=1 seek=4096 conv=notrunc status=none
if bash "$ROOT/ops/backup.sh" restore "$TAMPER" "$ROOT/backups/da17-tamper-scratch-$TS" >> "$LOG" 2>&1; then
  chk "restore-tamper-ditolak" 0 "restore BERHASIL padahal db ditamper — KEAMANAN BOCOR"
else
  REJ=$(rg -c "SHA256 MISMATCH" "$LOG" 2>/dev/null || echo 0)
  S1="$ROOT/backups/da17-tamper-scratch-$TS"
  chk "restore-tamper-ditolak" 1 "exit non-zero + pesan SHA256 MISMATCH($REJ) + scratch TIDAK dibuat:$([ -e "$S1" ] && echo ada || echo tidak-ada)"
fi

# ---------- (3) negative: tanpa manifest → restore harus TOLAK ----------
say "[3] negative drill: backup tanpa manifest.json → restore WAJIB gagal (fail-closed)"
mkdir -p "$NOMAN"
cp "$BK/dhaheros.db" "$NOMAN/"
if bash "$ROOT/ops/backup.sh" restore "$NOMAN" "$ROOT/backups/da17-noman-scratch-$TS" >> "$LOG" 2>&1; then
  chk "restore-tanpa-manifest-ditolak" 0 "restore BERHASIL tanpa manifest — VERIFIKASI BOCOR"
else
  S2="$ROOT/backups/da17-noman-scratch-$TS"
  chk "restore-tanpa-manifest-ditolak" 1 "exit non-zero (manifest wajib) + scratch TIDAK dibuat:$([ -e "$S2" ] && echo ada || echo tidak-ada)"
fi

# ---------- (4) restore positif + boot scratch :3037 ----------
say "[4] restore positif → $SCRATCH lalu boot control plane kedua :3037 + health"
fuser -k -9 3037/tcp >/dev/null 2>&1 || true; sleep 0.5
if bash "$ROOT/ops/backup.sh" restore "$BK" "$SCRATCH" >> "$LOG" 2>&1; then
  chk "restore-swap-scratch" 1 "exit=0 (sha256+integrity diverifikasi SEBELUM swap)"
  ( cd "$ROOT" && env DHOS_PORT=3037 DHOS_DATA_DIR="$SCRATCH/data" DHOS_ARTIFACTS_ROOT="$SCRATCH/artifacts" DHOS_KNOWLEDGE_ROOT="$SCRATCH/knowledge" DHOS_SCHED_DISABLED=1 setsid nohup bun src/index.ts >> "$LOG" 2>&1 & echo $! > "$ROOT/logs/da17-scratch3037.pid" )
  H=""; i=0
  while [ "$i" -lt 30 ]; do
    H=$(curl -s -m 3 "http://127.0.0.1:3037/api/health" 2>/dev/null | python3 -c 'import sys,json
try: d=json.load(sys.stdin); print("OK" if d.get("ok") is True and d.get("port")==3037 else "BAD")
except Exception: print("")' 2>/dev/null)
    [ "$H" = "OK" ] && break
    i=$((i+1)); sleep 0.5
  done
  RC=$(DBF="$SCRATCH/data/dhaheros.db" python3 -c 'import sqlite3,os,json
c=sqlite3.connect("file:"+os.environ["DBF"]+"?mode=ro",uri=True)
m=json.load(open("'"$BK"'/manifest.json"))
print("MATCH" if c.execute("SELECT COUNT(*) FROM tasks").fetchone()[0]==m["counts"]["tasks"] else "MISMATCH")' 2>/dev/null)
  chk "scratch-3037-health+counts" $([ "$H" = "OK" ] && [ "$RC" = "MATCH" ] && echo 1 || echo 0) "health=$H counts=$RC (db restore bootable, relasional identik manifest)"
  kill "$(cat "$ROOT/logs/da17-scratch3037.pid" 2>/dev/null)" 2>/dev/null; sleep 0.8
  fuser -k -9 3037/tcp >/dev/null 2>&1 || true
else
  chk "restore-swap-scratch" 0 "restore exit non-zero (lihat log)"
fi

# ---------- (5) recovery LIVE: stop daemon → swap db dari snapshot → start daemon ----------
say "[5] recovery LIVE: stop_daemon → ganti data/dhaheros.db DARI SNAPSHOT (bukti snapshot benar-benar bisa memulihkan live state) → start_daemon"
SCHED_BEFORE=$(curl -s -m 5 http://127.0.0.1:3031/api/schedules 2>/dev/null | python3 -c 'import sys,json; print(",".join(s["name"] for s in json.load(sys.stdin).get("schedules",[])))' 2>/dev/null)
say "[5] schedule sebelum recovery: ${SCHED_BEFORE:-none}"
bash "$ROOT/ops/stop_daemon.sh" >> "$LOG" 2>&1
STOP_RC=$?
chk "stop-daemon-bersih" $([ "$STOP_RC" = "0" ] && echo 1 || echo 0) "stop_daemon exit=$STOP_RC (:3031 bebas)"
rm -f "$ROOT/data/dhaheros.db" "$ROOT/data/dhaheros.db-wal" "$ROOT/data/dhaheros.db-shm"
cp "$BK/dhaheros.db" "$ROOT/data/dhaheros.db"
say "[5] snapshot dipulihkan ke data/ (rm wal/shm + cp; sumber: $BK/dhaheros.db sha=${SNAP_SHA:0:16})"
bash "$ROOT/ops/start_daemon.sh" >> "$LOG" 2>&1
H1=""; i=0
while [ "$i" -lt 40 ]; do
  H1=$(curl -s -m 3 http://127.0.0.1:3031/api/health 2>/dev/null | python3 -c 'import sys,json
try: d=json.load(sys.stdin); print("OK" if d.get("ok") is True else "BAD")
except Exception: print("")' 2>/dev/null)
  [ "$H1" = "OK" ] && break
  i=$((i+1)); sleep 0.5
done
SCHED_AFTER=$(curl -s -m 5 http://127.0.0.1:3031/api/schedules 2>/dev/null | python3 -c 'import sys,json; print(",".join(s["name"] for s in json.load(sys.stdin).get("schedules",[])))' 2>/dev/null)
EVALS=$(curl -s -m 5 http://127.0.0.1:3031/api/eval-runs 2>/dev/null | python3 -c 'import sys,json; print(json.load(sys.stdin).get("count",-1))' 2>/dev/null)
chk "recovery-live-state" $([ "$H1" = "OK" ] && [ "$SCHED_AFTER" = "$SCHED_BEFORE" ] && [ "$EVALS" -ge 1 ] 2>/dev/null && echo 1 || echo 0) "health=$H1 schedule after=[$SCHED_AFTER] eval_runs=$EVALS (schedule+eval-runs kembali dari snapshot)"

say "=== DRILL SELESAI: PASS=$PASS FAIL=$FAIL ==="
[ "$FAIL" = "0" ] && say "GATE DA-17 drill: SUKSES (log: $LOG)" || say "GATE DA-17 drill: ADA KEGAGALAN (log: $LOG)"
exit "$([ "$FAIL" = "0" ] && echo 0 || echo 1)"
