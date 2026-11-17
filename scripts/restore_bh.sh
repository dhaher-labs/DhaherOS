#!/usr/bin/env bash
# restore_bh.sh — ensure the DhaherOS workspace is present & healthy.
#
# Rebrand note (run-33, DL-37 2026-11-06): BlackHornet source is GONE
# (bh.git bare repo corrupt, /home/z/blackhornet absent). Per the pivot,
# BlackHornet is now a runtime LAYER inside dhaheros/ (built run-33:
# python3 adapter + 11 execution seats + mission.py at
# dhaheros/runtimes/blackhornet/).
#
# Logic:
#   (1) If dhaheros/ is present & healthy (src/index.ts + data/dhaheros.db)
#       -> emit one-line success and exit 0 (NO network).
#   (2) Otherwise -> fall back to LEGACY network clone of /home/z/blackhornet
#       from codeberg/github (DHOS_LEGACY path; warning emitted). The
#       recovered tree would be the OLD Python quant platform, NOT the
#       current DhaherOS runtime layer; re-run run-33 to rebuild dhaheros/.
#
# Hard constraints (unchanged from prior version):
#   - Never echo token/credential values.
#   - One-line output on success; one-line on failure.
#   - Idempotent; safe to re-run.
set -u

DHOS=/home/z/my-project/dhaheros
BH=/home/z/blackhornet
BARE=/home/z/my-project/bh.git
CB_LINE=42; GH3_LINE=20
tok() { awk -v n="$1" 'NR==n{print; exit}' /home/z/my-project/credentials/creds.txt | tr -d '\r\n '; }

# (1) Healthy DhaherOS workspace -> done, no network.
if [ -f "$DHOS/src/index.ts" ] && [ -f "$DHOS/data/dhaheros.db" ]; then
  echo "OK: DhaherOS control plane present, blackhornet runtime layer at dhaheros/runtimes/blackhornet/ (built run-33)"
  exit 0
fi

# (2) DhaherOS absent/corrupt -> LEGACY recovery path (network clone of
#     historical BlackHornet source). WARNING: legacy; the recovered
#     /home/z/blackhornet tree is the OLD Python quant platform, not the
#     current DhaherOS runtime layer.
echo "WARN: dhaheros/ absent or corrupt — attempting LEGACY BlackHornet recovery (not current runtime layer)" >&2
rm -rf "$BH"

# (2a) local bare mirror first (no network)
if [ -d "$BARE" ] && git -C "$BARE" rev-parse HEAD >/dev/null 2>&1; then
  if git clone -q "$BARE" "$BH" 2>/dev/null; then
    git -C "$BH" remote remove origin 2>/dev/null
    echo "OK: DHOS_LEGACY blackhornet restored from local bare $(git -C "$BH" rev-parse --short HEAD) — LEGACY, re-run run-33 to rebuild dhaheros/"
    exit 0
  fi
fi

# (2b) network fallback (1 attempt each, sanitized; credentials never echoed)
CB=$(tok "$CB_LINE"); GH3=$(tok "$GH3_LINE")
for url in "https://mulkymalikuldhr:$CB@codeberg.org/mulkymalikuldhr/blackhornet.git" \
           "https://x-access-token:$GH3@github.com/mulkymalikuldhaher/blackhornet.git"; do
  if timeout 120 git clone -q "$url" "$BH" 2>/tmp/rbh_err; then
    git -C "$BH" remote remove origin 2>/dev/null
    # refresh bare mirror
    rm -rf "$BARE"; git clone -q --bare "$BH" "$BARE" 2>/dev/null
    echo "OK: DHOS_LEGACY blackhornet cloned from network $(git -C "$BH" rev-parse --short HEAD) — LEGACY, re-run run-33 to rebuild dhaheros/"
    exit 0
  fi
done

echo "FAIL: dhaheros/ absent and legacy blackhornet restore failed (all sources)" >&2
exit 1
