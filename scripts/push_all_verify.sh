#!/usr/bin/env bash
# Task 14: push commit test-fix ke 5 remote + verifikasi sinkron (tanpa echo token)
set -u
CREDS=/home/z/my-project/credentials/creds.txt
REPO=/home/z/blackhornet

T2=$(awk 'NR==14{print; exit}' "$CREDS" | tr -d '\r\n ')   # GH mulkymalikuldhrs
T3=$(awk 'NR==20{print; exit}' "$CREDS" | tr -d '\r\n ')   # GH mulkymalikuldhaher
T4=$(awk 'NR==26{print; exit}' "$CREDS" | tr -d '\r\n ')   # GH org dhaher-labs
TCB=$(awk 'NR==42{print; exit}' "$CREDS" | tr -d '\r\n ')  # Codeberg

sanitize() { sed -e "s/${T2}/[T2]/g" -e "s/${T3}/[T3]/g" -e "s/${T4}/[T4]/g" -e "s/${TCB}/[TCB]/g"; }

declare -A REMOTES=(
  ["gh-mulkymalikuldhaher"]="https://x-access-token:${T3}@github.com/mulkymalikuldhaher/blackhornet.git"
  ["gh-mulkymalikuldhrs"]="https://x-access-token:${T2}@github.com/mulkymalikuldhrs/blackhornet.git"
  ["gh-dhaher-labs"]="https://x-access-token:${T4}@github.com/dhaher-labs/blackhornet.git"
  ["cb-mulkymalikuldhr"]="https://mulkymalikuldhr:${TCB}@codeberg.org/mulkymalikuldhr/blackhornet.git"
  ["cb-Dhaher-Labs"]="https://mulkymalikuldhr:${TCB}@codeberg.org/Dhaher-Labs/blackhornet.git"
)

LOCAL=$(git -C "$REPO" rev-parse main)
echo "local main: $LOCAL"
FAIL=0
for name in gh-mulkymalikuldhaher gh-mulkymalikuldhrs gh-dhaher-labs cb-mulkymalikuldhr cb-Dhaher-Labs; do
  url="${REMOTES[$name]}"
  OUT=$(git -C "$REPO" push "$url" main 2>&1); RC=$?
  echo "== $name: rc=$RC"
  printf '%s\n' "$OUT" | sanitize | sed 's/^/   /' | head -4
  [ $RC -ne 0 ] && FAIL=1
done

echo "=== VERIFY ls-remote (publik, tanpa token) ==="
declare -A PUB=(
  ["gh-mulkymalikuldhaher"]="https://github.com/mulkymalikuldhaher/blackhornet.git"
  ["gh-mulkymalikuldhrs"]="https://github.com/mulkymalikuldhrs/blackhornet.git"
  ["gh-dhaher-labs"]="https://github.com/dhaher-labs/blackhornet.git"
  ["cb-mulkymalikuldhr"]="https://codeberg.org/mulkymalikuldhr/blackhornet.git"
  ["cb-Dhaher-Labs"]="https://codeberg.org/Dhaher-Labs/blackhornet.git"
)
for name in gh-mulkymalikuldhaher gh-mulkymalikuldhrs gh-dhaher-labs cb-mulkymalikuldhr cb-Dhaher-Labs; do
  R=$(git ls-remote "${PUB[$name]}" refs/heads/main 2>/dev/null | awk '{print $1}')
  if [ "$R" = "$LOCAL" ]; then echo "OK   $name $R"; else echo "DIFF $name remote=${R:-none}"; FAIL=1; fi
done
[ $FAIL -eq 0 ] && echo "HASIL: ALL 5 REMOTES SYNCED" || echo "HASIL: ADA YANG GAGAL"
exit $FAIL
