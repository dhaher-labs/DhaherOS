#!/usr/bin/env bash
# Task 20 sub-run 06:55 11-01 — uji diferensial pola spawn dev-restart (v2).
# Buktikan: pola LAMA meninggalkan wrapper bash (cmdline = nama harness),
#           pola BARU (exec setsid) tidak meninggalkan apa pun.
# Murni sandbox mktemp; tanpa sentuh proses produksi / repo / token.
set -u
SBOX=$(mktemp -d /tmp/spawnleak.XXXXXX)
trap 'rm -rf "$SBOX"' EXIT

# pola LAMA (subshell + nohup &, TANPA exec) — dummy: sleep 97
cat > "$SBOX/old_harness.sh" <<EOF
#!/usr/bin/env bash
set -u
PROJ="$SBOX"
( cd "\$PROJ" && nohup sleep 97 </dev/null >> "\$PROJ/dev.log" 2>&1 & )
( cd "\$PROJ" && nohup sleep 97 </dev/null >> "\$PROJ/dev.log" 2>&1 & )
sleep 2
echo "OLD Wrappers=\$(pgrep -fc 'bash .*old_harness.sh') Sleeps=\$(pgrep -fc 'sleep 97')"
exit 0
EOF
# pola BARU (exec setsid nohup)
cat > "$SBOX/new_harness.sh" <<EOF
#!/usr/bin/env bash
set -u
PROJ="$SBOX"
( cd "\$PROJ" && exec setsid nohup sleep 97 </dev/null >> "\$PROJ/dev.log" 2>&1 ) &
( cd "\$PROJ" && exec setsid nohup sleep 97 </dev/null >> "\$PROJ/dev.log" 2>&1 ) &
sleep 2
echo "NEW Wrappers=\$(pgrep -fc 'bash .*new_harness.sh') Sleeps=\$(pgrep -fc 'sleep 97')"
exit 0
EOF
chmod +x "$SBOX/old_harness.sh" "$SBOX/new_harness.sh"

bash "$SBOX/old_harness.sh" > "$SBOX/out_old.txt" 2>&1
bash "$SBOX/new_harness.sh" > "$SBOX/out_new.txt" 2>&1
sleep 1

echo "--- hasil (2 spawn per harness) ---"
cat "$SBOX/out_old.txt" "$SBOX/out_new.txt"
OLD_W=$(sed -n 's/.*Wrappers=\([0-9]*\).*/\1/p' "$SBOX/out_old.txt" | head -1)
NEW_W=$(sed -n 's/.*Wrappers=\([0-9]*\).*/\1/p' "$SBOX/out_new.txt" | head -1)

rc=0
if [ "${OLD_W:-0}" -ge 3 ]; then echo "TEST-A PASS: pola LAMA terbukti bocor ($OLD_W match = self + 2 wrapper)"; else echo "TEST-A INCONCLUSIVE ($OLD_W)"; rc=1; fi
if [ "${NEW_W:-9}" = "1" ]; then echo "TEST-B PASS: pola BARU bersih (1 match = self saja, tanpa wrapper)"; else echo "TEST-B FAIL ($NEW_W)"; rc=1; fi
exit $rc
