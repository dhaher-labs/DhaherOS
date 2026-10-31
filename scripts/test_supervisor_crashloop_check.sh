#!/usr/bin/env bash
# test_supervisor_crashloop_check.sh — verifikasi hardening (1c) supervisor v2 (crash-loop alert)
# Task 20 sub-run 13:45 (job 483330, 2026-10-31).
#
# Menguji logika crashloop_check() supervisor v2 dalam SANDBOX TERISOLASI (PROJ di-sed
# ke mktemp -d; wait_cycle utama 60s -> 1s agar 3 cycle muat < 30 dtk), TANPA menyentuh
# supervisor/daemon live (1272/1285):
#   Skenario: pidfile daemon menunjuk pid MATI -> supervisor restart 3x berturut
#   (stub instan yang langsung exit, sehingga tiap cycle daemon "mati" lagi)
#   -> >=3 restart dalam <900s -> beat ALERT crash-loop SEKALI (lalu RESTART_EPOCHS reset).
# Spawn ecosystem_keepalive.sh digantikan stub yang exit segera (simulasi crash-loop nyata).
# Verdict PASS/FAIL; bukti = beat ALERT di keepalive.log sandbox + counter restart #3.
set -u
SRC=/home/z/my-project/scripts/ecosystem_supervisor.sh
FAIL=0

DIR=$(mktemp -d)
# Stub daemon yang LANGSUNG MATI (crash-loop simulasi): tulis pidfile lalu exit
cat > "$DIR/stub_keepalive.sh" <<STUB
#!/usr/bin/env bash
echo \$\$ > "$DIR/.keepalive.pid"
printf '{"updated": "stub-crash", "daemon_pid": %s}\n' \$\$ > "$DIR/keepalive_state.json"
exit 0
STUB
chmod +x "$DIR/stub_keepalive.sh"

# Isolasi penuh: PROJ -> sandbox; spawn keepalive -> stub; wait_cycle 60 -> 1 (hanya loop utama)
sed -e "s|^PROJ=/home/z/my-project|PROJ=$DIR|" \
    -e 's|scripts/ecosystem_keepalive.sh|stub_keepalive.sh|' \
    -e 's|wait_cycle 60|wait_cycle 1|' \
    "$SRC" > "$DIR/sup_sandbox.sh"
if ! bash -n "$DIR/sup_sandbox.sh"; then
  echo "GATE FAIL: syntax salinan sandbox"; rm -rf "$DIR"; exit 1
fi

# pidfile awal: pid MATI (spawn lalu kill) supaya cycle pertama sudah restart
sleep 60 >/dev/null 2>&1 &
DEAD=$!
kill "$DEAD" 2>/dev/null
wait "$DEAD" 2>/dev/null
echo "$DEAD" > "$DIR/.keepalive.pid"

timeout 30 bash "$DIR/sup_sandbox.sh" >/dev/null 2>&1

# -- Assertions --
ALERTS=$(grep -c "ALERT: daemon crash-loop terdeteksi" "$DIR/keepalive.log" 2>/dev/null || echo 0)
RESTARTS=$(grep -c "keepalive daemon MATI -> direstart supervisor" "$DIR/keepalive.log" 2>/dev/null || echo 0)
R3=$(grep -c "restart #3)" "$DIR/keepalive.log" 2>/dev/null || echo 0)

if [ "${ALERTS:-0}" -ge 1 ]; then
  echo "  [ALERT] beat crash-loop ditemukan (${ALERTS}x) OK"
else
  echo "  [ALERT] GAGAL: beat 'ALERT: daemon crash-loop terdeteksi' TIDAK ada"; FAIL=1
fi
if [ "${ALERTS:-0}" -eq $((RESTARTS / 3)) ]; then
  echo "  [SEKALI] alert 1x per kejadian: ${ALERTS} alert utk ${RESTARTS} restart (floor(n/3), reset per kejadian) OK"
else
  echo "  [SEKALI] GAGAL: ${ALERTS:-0} alert utk ${RESTARTS:-0} restart (harus = floor(restarts/3))"; FAIL=1
fi
if [ "${RESTARTS:-0}" -ge 3 ]; then
  echo "  [RESTART] ${RESTARTS}x daemon direstart oleh supervisor OK"
else
  echo "  [RESTART] GAGAL: hanya ${RESTARTS:-0} restart tercatat (butuh >=3)"; FAIL=1
fi
if [ "${R3:-0}" -ge 1 ]; then
  echo "  [COUNTER] restart #3 tercatat OK"
else
  echo "  [COUNTER] GAGAL: tidak ada baris 'restart #3)'"; FAIL=1
fi

if [ "$FAIL" != "0" ]; then
  echo "--- DEBUG: keepalive.log sandbox (tail) ---"
  tail -n 12 "$DIR/keepalive.log" 2>/dev/null
fi
rm -rf "$DIR" 2>/dev/null
if [ "$FAIL" = "0" ]; then
  echo "VERDICT: PASS — hardening (1c) crash-loop alert supervisor v2 terverifikasi"
else
  echo "VERDICT: FAIL"
fi
exit "$FAIL"
