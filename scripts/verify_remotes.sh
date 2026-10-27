#!/usr/bin/env bash
# Task 14-a: verifikasi 5 remote live @ main 1f18970d + tag v7.0.0 (93f745e)
# Token dibaca dari creds.txt, TIDAK PERNAH dicetak (stderr di-sanitize).
set -u
CREDS=/home/z/my-project/upload/creds.txt
EXPECT_MAIN=1f18970d0f818a8f536f889fb5595b319fcca9bc
EXPECT_TAG=93f45ePLACEHOLDER

# --- ambil token (tidak di-echo) ---
GH2=$(awk 'NR==14{print; exit}' "$CREDS" | tr -d '\r\n ')   # mulkymalikuldhrs
GH3=$(awk 'NR==20{print; exit}' "$CREDS" | tr -d '\r\n ')   # mulkymalikuldhaher (personal push/admin)
GH4=$(awk 'NR==26{print; exit}' "$CREDS" | tr -d '\r\n ')   # org dhaher-labs
CB=$(awk  'NR==42{print; exit}' "$CREDS" | tr -d '\r\n ')   # codeberg

EXPECT_TAG=93f745edd2d9883f9a2e54f4feaddcb15b63289c

check() { # $1 label, $2 url, $3 token
  local out rc
  out=$(git ls-remote "$2" refs/heads/main "refs/tags/v7.0.0^{}" 2>&1)
  rc=$?
  if [ $rc -ne 0 ]; then
    echo "[$1] FAIL rc=$rc: $(printf '%s' "$out" | sed -e "s/$3/[TOKEN]/g" -e 's/https:\/\/[^@]*@/https:\/\/[REDACTED]@/g' | head -2 | tr '\n' ' ')"
    return 1
  fi
  local rm rt
  rm=$(printf '%s\n' "$out" | awk '$2=="refs/heads/main"{print $1}')
  rt=$(printf '%s\n' "$out" | awk '$2=="refs/tags/v7.0.0^{}"{print $1}')
  if [ "$rm" = "$EXPECT_MAIN" ] && [ "$rt" = "$EXPECT_TAG" ]; then
    echo "[$1] OK main=$rm tag(v7.0.0)=$rt"
    return 0
  else
    echo "[$1] MISMATCH main=${rm:-none} tag=${rt:-none}"
    return 1
  fi
}

FAIL=0
check "GH mulkymalikuldhaher" "https://x-access-token:$GH3@github.com/mulkymalikuldhaher/blackhornet.git" "$GH3" || FAIL=$((FAIL+1))
check "GH mulkymalikuldhrs  " "https://x-access-token:$GH2@github.com/mulkymalikuldhrs/blackhornet.git" "$GH2" || FAIL=$((FAIL+1))
check "GH dhaher-labs (org) " "https://x-access-token:$GH4@github.com/dhaher-labs/blackhornet.git" "$GH4" || FAIL=$((FAIL+1))
check "CB mulkymalikuldhr   " "https://mulkymalikuldhr:$CB@codeberg.org/mulkymalikuldhr/blackhornet.git" "$CB" || FAIL=$((FAIL+1))
check "CB Dhaher-Labs (org) " "https://mulkymalikuldhr:$CB@codeberg.org/Dhaher-Labs/blackhornet.git" "$CB" || FAIL=$((FAIL+1))

echo "=== TOTAL: $((5-FAIL))/5 remote OK, $FAIL fail ==="
[ $FAIL -eq 0 ]
