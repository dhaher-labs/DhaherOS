#!/usr/bin/env bash
# Task 19 sub-run 06:35 — test guard v3 (fix reuse-PID) di sandbox terisolasi.
# [A] daemon guard: pidfile owner = proses hidup BUKAN keepalive -> AMBIL ALIH
# [B] daemon guard: pidfile owner = pseudo-keepalive hidup -> TOLAK duplikat
# [C] supervisor guard: pidfile owner = proses hidup BUKAN supervisor -> AMBIL ALIH
# [D] supervisor guard: pidfile owner = pseudo-supervisor hidup -> TOLAK duplikat
set -u
SRC=/home/z/my-project/scripts
SBX=$(mktemp -d /tmp/sbx_guard_v3_XXXX)
echo "sandbox: $SBX"
for f in ecosystem_keepalive.sh ecosystem_supervisor.sh; do
  sed "s|/home/z/my-project|$SBX|g" "$SRC/$f" > "$SBX/$f"
done
bash -n "$SBX/ecosystem_keepalive.sh" && bash -n "$SBX/ecosystem_supervisor.sh" || { echo "FAIL: syntax sandbox"; exit 1; }

VERDICT=0
say() { echo "$1"; [ "$1" = "${1#PASS}" ] || true; case "$1" in PASS*) : ;; FAIL*) VERDICT=1 ;; esac; }

cleanup() {
  pkill -f "$SBX" 2>/dev/null
  pkill -f "sbx_guard_v3" 2>/dev/null
  sleep 1
  rm -rf "$SBX"
}
trap cleanup EXIT

# === [A] daemon: pidfile = live plain sleep -> ambil alih ===
SLP_A=$(bash -c 'sleep 40 & echo $!')
echo "$SLP_A" > "$SBX/.keepalive.pid"
timeout 12 bash "$SBX/ecosystem_keepalive.sh" >/dev/null 2>&1; RC_A=$?
NEWPID_A=$(cat "$SBX/.keepalive.pid" 2>/dev/null)
if [ "$RC_A" = "124" ] && [ -n "$NEWPID_A" ] && [ "$NEWPID_A" != "$SLP_A" ] && grep -q "pidfile basi (pid $SLP_A mati/bukan daemon) -> ambil alih" "$SBX/keepalive.log"; then
  say "PASS [A] daemon ambil alih pidfile basi (owner lama sleep $SLP_A -> daemon $NEWPID_A, rc=$RC_A=masuk loop)"
else
  say "FAIL [A] rc=$RC_A pidfile=$NEWPID_A owner_lama=$SLP_A"; tail -3 "$SBX/keepalive.log"
fi
pkill -f "$SBX" 2>/dev/null; sleep 1; rm -f "$SBX/.keepalive.pid" "$SBX/keepalive.log" "$SBX/keepalive_state.json"

# === [B] daemon: pidfile = pseudo-keepalive hidup -> tolak ===
bash -c "exec -a 'bash $SBX/ecosystem_keepalive.sh' /bin/sleep 40 & echo \$!" > "$SBX/pseudo_b" 2>/dev/null
PSEUDO_B=$(cat "$SBX/pseudo_b")
sleep 0.3; kill -0 "$PSEUDO_B" 2>/dev/null || { echo "FAIL: pseudo-keepalive tidak hidup"; exit 1; }
echo "$PSEUDO_B" > "$SBX/.keepalive.pid"
timeout 10 bash "$SBX/ecosystem_keepalive.sh" >/dev/null 2>&1; RC_B=$?
NEWPID_B=$(cat "$SBX/.keepalive.pid" 2>/dev/null)
if [ "$RC_B" = "0" ] && [ "$NEWPID_B" = "$PSEUDO_B" ] && grep -q "keepalive DUPlikat ditolak (pid $PSEUDO_B = daemon keepalive masih hidup)" "$SBX/keepalive.log"; then
  say "PASS [B] daemon tolak duplikat (owner $PSEUDO_B = pseudo-keepalive; pidfile tak berubah; rc=0 cepat)"
else
  say "FAIL [B] rc=$RC_B pidfile=$NEWPID_B pseudo=$PSEUDO_B"; tail -3 "$SBX/keepalive.log"
fi
kill "$PSEUDO_B" 2>/dev/null; pkill -f "$SBX" 2>/dev/null; sleep 1; rm -f "$SBX/.keepalive.pid" "$SBX/keepalive.log"

# === [C] supervisor: pidfile = live plain sleep -> ambil alih ===
SLP_C=$(bash -c 'sleep 40 & echo $!')
echo "$SLP_C" > "$SBX/.ecosystem_supervisor.pid"
timeout 12 bash "$SBX/ecosystem_supervisor.sh" >/dev/null 2>&1; RC_C=$?
NEWPID_C=$(cat "$SBX/.ecosystem_supervisor.pid" 2>/dev/null)
if [ "$RC_C" = "124" ] && [ -n "$NEWPID_C" ] && [ "$NEWPID_C" != "$SLP_C" ] && grep -q "pidfile basi (pid $SLP_C mati/bukan supervisor) -> ambil alih" "$SBX/keepalive.log"; then
  say "PASS [C] supervisor ambil alih pidfile basi (owner lama sleep $SLP_C -> supervisor $NEWPID_C, rc=$RC_C=masuk loop)"
else
  say "FAIL [C] rc=$RC_C pidfile=$NEWPID_C owner_lama=$SLP_C"; tail -3 "$SBX/keepalive.log"
fi
pkill -f "$SBX" 2>/dev/null; sleep 1; rm -f "$SBX/.ecosystem_supervisor.pid" "$SBX/keepalive.log"

# === [D] supervisor: pidfile = pseudo-supervisor hidup -> tolak ===
bash -c "exec -a 'bash $SBX/ecosystem_supervisor.sh' /bin/sleep 40 & echo \$!" > "$SBX/pseudo_d" 2>/dev/null
PSEUDO_D=$(cat "$SBX/pseudo_d")
sleep 0.3; kill -0 "$PSEUDO_D" 2>/dev/null || { echo "FAIL: pseudo-supervisor tidak hidup"; exit 1; }
echo "$PSEUDO_D" > "$SBX/.ecosystem_supervisor.pid"
timeout 10 bash "$SBX/ecosystem_supervisor.sh" >/dev/null 2>&1; RC_D=$?
NEWPID_D=$(cat "$SBX/.ecosystem_supervisor.pid" 2>/dev/null)
if [ "$RC_D" = "0" ] && [ "$NEWPID_D" = "$PSEUDO_D" ] && grep -q "supervisor DUPlikat ditolak (pid $PSEUDO_D = supervisor masih hidup)" "$SBX/keepalive.log"; then
  say "PASS [D] supervisor tolak duplikat (owner $PSEUDO_D = pseudo-supervisor; pidfile tak berubah; rc=0 cepat)"
else
  say "FAIL [D] rc=$RC_D pidfile=$NEWPID_D pseudo=$PSEUDO_D"; tail -3 "$SBX/keepalive.log"
fi
kill "$PSEUDO_D" 2>/dev/null

echo "---"
if [ "$VERDICT" = "0" ]; then echo "HASIL: 4/4 PASS"; else echo "HASIL: ADA YANG GAGAL"; fi
