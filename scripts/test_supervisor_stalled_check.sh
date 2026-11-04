#!/usr/bin/env bash
# test_supervisor_stalled_check.sh — verifikasi hardening (1b) supervisor v2 (stalled-check)
# Task 20 sub-run 12:45 (job 483330, 2026-10-31); DIPERBAIKI Task 20 sub-run 03:45 (2026-11-05).
#
# FIX 03:45: dummy daemon lama cuma `sleep 30` — TIDAK lolos liveness v3 supervisor
# (cmdline harus mengandung 'ecosystem_keepalive.sh'), jadi supervisor selalu mengambil
# jalur 'daemon MATI -> restart biasa' dan stalled_check TIDAK pernah dievaluasi
# (false-negative: VERDICT FAIL padahal logika supervisor benar). Dummy kini proses
# bash nyata bernama ecosystem_keepalive.sh (loop sleep) supaya KALIVE=1 dan
# stalled_check benar-benar tereksekusi.
#
# Menguji logika stalled_check() supervisor v2 dalam SANDBOX TERISOLASI (PROJ di-sed
# ke mktemp -d), TANPA menyentuh supervisor/daemon live:
#   Skenario A: keepalive_state.json HILANG padahal pid daemon hidup -> ALERT + restart
#   Skenario B: keepalive_state.json usia > 1800s (stalled) -> ALERT + restart
# Spawn ecosystem_keepalive.sh di dalam salinan digantikan stub (tulis pidfile + state
# segar), sehingga tidak ada proses daemon sungguhan yang dilahirkan.
# Verdict PASS/FAIL; bukti = beat ALERT di keepalive.log sandbox + pidfile berganti.
set -u
SRC=/home/z/my-project/scripts/ecosystem_supervisor.sh
FAIL=0

# Stub daemon: meniru perilaku minimal ecosystem_keepalive.sh (tulis pidfile + state segar)
make_stub() {
  local dir="$1"
  cat > "$dir/stub_keepalive.sh" <<STUB
#!/usr/bin/env bash
PROJ="$dir"
echo \$\$ > "$dir/.keepalive.pid"
printf '{"updated": "stub", "daemon_pid": %s}\n' \$\$ > "$dir/keepalive_state.json"
STUB
  chmod +x "$dir/stub_keepalive.sh"
}

make_sandbox() {
  local dir="$1"
  mkdir -p "$dir"
  # Isolasi penuh: PROJ -> sandbox dir; spawn keepalive -> stub_keepalive.sh
  sed -e "s|^PROJ=/home/z/my-project|PROJ=$dir|" \
      -e 's|scripts/ecosystem_keepalive.sh|stub_keepalive.sh|' \
      "$SRC" > "$dir/sup_sandbox.sh"
  bash -n "$dir/sup_sandbox.sh" || { echo "GATE FAIL: syntax salinan sandbox"; FAIL=1; return 1; }
  make_stub "$dir"
  # Dummy daemon "hidup" yang LOLOS liveness v3: argv mengandung 'ecosystem_keepalive.sh'
  # (cmdline-check supervisor). Loop-stub ini TIDAK menulis state — skenario A/B yang
  # mengatur kondisi keepalive_state.json (hilang / stalled 45 menit).
  # stdout redirect wajib: tanpa itu bg-sleep menahan pipe command-substitution.
  cat > "$dir/ecosystem_keepalive.sh" <<DUMMY
#!/usr/bin/env bash
echo \$\$ > "$dir/.keepalive.pid"
sleep 45
DUMMY
  chmod +x "$dir/ecosystem_keepalive.sh"
  bash "$dir/ecosystem_keepalive.sh" >/dev/null 2>&1 &
  local dummy=$!
  echo "$dummy" > "$dir/.dummy.pid"
}

run_scenario() {
  local name="$1" dir="$2" expect="$3"
  local dummy prepid
  make_sandbox "$dir" || return 1
  dummy=$(cat "$dir/.dummy.pid")
  # Skenario A: state HILANG; Skenario B: state ada tapi usia 45 menit (> 1800s)
  if [ "$name" = "B" ]; then
    printf '{"updated": "lama", "daemon_pid": %s}\n' "$dummy" > "$dir/keepalive_state.json"
    touch -d '45 minutes ago' "$dir/keepalive_state.json"
  fi
  prepid=$(cat "$dir/.keepalive.pid")
  timeout 8 bash "$dir/sup_sandbox.sh" >/dev/null 2>&1
  # Assertions
  if grep -q "$expect" "$dir/keepalive.log" 2>/dev/null; then
    echo "  [$name] beat ALERT ditemukan: '$expect' OK"
  else
    echo "  [$name] GAGAL: beat '$expect' TIDAK ada di log sandbox"; FAIL=1
  fi
  local newpid
  newpid=$(cat "$dir/.keepalive.pid" 2>/dev/null || echo 0)
  if [ -n "$newpid" ] && [ "$newpid" != "$prepid" ] && [ "$newpid" != "$dummy" ]; then
    echo "  [$name] pidfile berganti $prepid -> $newpid (stub di-restart) OK"
  else
    echo "  [$name] GAGAL: pidfile tidak berganti ke stub baru (pre=$prepid, post=$newpid)"; FAIL=1
  fi
  if [ "$name" = "A" ]; then
    [ -f "$dir/keepalive_state.json" ] && echo "  [A] state dibuat ulang oleh stub OK" \
      || { echo "  [A] GAGAL: state tidak dibuat ulang"; FAIL=1; }
  fi
}

DIR_A=$(mktemp -d)
DIR_B=$(mktemp -d)
echo "== Skenario A: state hilang, daemon hidup =="
run_scenario "A" "$DIR_A" "ALERT: keepalive_state.json hilang padahal daemon hidup"
echo "== Skenario B: state stalled > 1800s =="
run_scenario "B" "$DIR_B" "hidup tapi STALLED"

# Bersih-bersih sandbox (stub/proses dummy mati sendiri: stub exit, sleep 30 timeout)
rm -rf "$DIR_A" "$DIR_B" 2>/dev/null

if [ "$FAIL" = "0" ]; then
  echo "VERDICT: PASS — hardening (1b) stalled-check supervisor v2 terverifikasi (2/2 skenario)"
else
  echo "VERDICT: FAIL"
fi
exit "$FAIL"
