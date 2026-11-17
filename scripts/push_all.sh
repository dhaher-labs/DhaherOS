#!/usr/bin/env bash
# Task 14: push main lokal (addd964) ke 5 remote blackhornet
# Token dibaca dari creds.txt, TIDAK PERNAH dicetak (output di-sanitize).
set -u
CREDS=/home/z/my-project/credentials/creds.txt
REPO=/home/z/blackhornet

GH2=$(awk 'NR==14{print; exit}' "$CREDS" | tr -d '\r\n ')
GH3=$(awk 'NR==20{print; exit}' "$CREDS" | tr -d '\r\n ')
GH4=$(awk 'NR==26{print; exit}' "$CREDS" | tr -d '\r\n ')
CB=$(awk  'NR==42{print; exit}' "$CREDS" | tr -d '\r\n ')

LOCAL=$(git -C "$REPO" rev-parse main)
echo "local main: $LOCAL"

push1() { # $1 label, $2 url, $3 token
  local out rc ok=0
  for i in 1 2 3; do
    out=$(git -C "$REPO" push "$2" main 2>&1); rc=$?
    if [ $rc -eq 0 ]; then ok=1; break; fi
    printf '%s\n' "$out" | sed -e "s/$3/[TOKEN]/g" -e 's#https://[^@]*@#https://[REDACTED]@#g' | head -2
    sleep 8
  done
  if [ $ok -eq 1 ]; then
    echo "[$1] PUSH OK: $(printf '%s\n' "$out" | sed -e "s/$3/[TOKEN]/g" | tail -1)"
  else
    echo "[$1] PUSH FAIL (3 attempt)"
  fi
}

push1 "GH mulkymalikuldhaher" "https://x-access-token:$GH3@github.com/mulkymalikuldhaher/blackhornet.git" "$GH3"
push1 "GH mulkymalikuldhrs  " "https://x-access-token:$GH2@github.com/mulkymalikuldhrs/blackhornet.git" "$GH2"
push1 "GH dhaher-labs (org) " "https://x-access-token:$GH4@github.com/dhaher-labs/blackhornet.git" "$GH4"
push1 "CB mulkymalikuldhr   " "https://mulkymalikuldhr:$CB@codeberg.org/mulkymalikuldhr/blackhornet.git" "$CB"
push1 "CB Dhaher-Labs (org) " "https://mulkymalikuldhr:$CB@codeberg.org/Dhaher-Labs/blackhornet.git" "$CB"

echo "=== verify ulang:"
bash /home/z/my-project/scripts/verify_remotes.sh
