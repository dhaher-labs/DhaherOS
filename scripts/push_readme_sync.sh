#!/usr/env bash
# push_readme_sync.sh — user order 2026-11-06: make repo pages consistent.
# Push docs-only commit (README_id/README_zh rebuilt as faithful v7 translations)
# to 4 live remotes. gh-mulkymalikuldhrs skipped (suspended, known condition).
# Tokens read in-memory, never echoed. No --force. Single attempt per remote.
set -u
BH=/home/z/blackhornet
tok() { awk -v n="$1" 'NR==n{print; exit}' /home/z/my-project/credentials/creds.txt | tr -d '\r\n '; }
CB=$(tok 42); GH3=$(tok 20); GH4=$(tok 26)

cd "$BH" || exit 1
echo "== changed files =="; git status --porcelain
git add README.md README_id.md README_zh.md
git -c user.name="Dhaher Labs Bot" -c user.email="bot@dhaher-labs.local" \
  commit -m "docs: rebuild README_id/README_zh as faithful v7.0.0 translations (replace pre-v7 v4.0.0 content); add language selector" \
  >/dev/null && echo "COMMIT OK $(git rev-parse --short HEAD)" || echo "COMMIT: nothing to commit or failed"
echo "HEAD: $(git rev-parse --short HEAD) (remote heads were c323315)"

push1() { # $1 label  $2 url
  if git -C "$BH" push "$2" main:main 2>/tmp/pr_err; then
    echo "PUSH OK  -> $1"
  else
    echo "PUSH FAIL -> $1 : $(grep -oE '(HTTP [0-9]{3}|rejected|error[^\n]{0,60})' /tmp/pr_err | head -1)"
  fi
}
push1 "CB mulkymalikuldhr    " "https://mulkymalikuldhr:${CB}@codeberg.org/mulkymalikuldhr/blackhornet.git"
push1 "CB Dhaher-Labs (org)  " "https://mulkymalikuldhr:${CB}@codeberg.org/Dhaher-Labs/blackhornet.git"
push1 "GH mulkymalikuldhaher " "https://x-access-token:${GH3}@github.com/mulkymalikuldhaher/blackhornet.git"
push1 "GH dhaher-labs (org)  " "https://x-access-token:${GH4}@github.com/dhaher-labs/blackhornet.git"
echo "done"
