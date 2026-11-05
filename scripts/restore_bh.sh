#!/usr/bin/env bash
# restore_bh.sh — pastikan worktree /home/z/blackhornet ada & sehat.
# Urutan: (1) sudah ada & HEAD valid -> selesai (nol network).
#         (2) restore dari bare mirror lokal /home/z/my-project/bh.git (nol network).
#         (3) fallback network: CB mulkymalikuldhr -> GH mulkymalikuldhaher.
# Tidak pernah echo token. Output 1 baris ringkas.
set -u
BH=/home/z/blackhornet
BARE=/home/z/my-project/bh.git
CB_LINE=42; GH3_LINE=20
tok() { awk -v n="$1" 'NR==n{print; exit}' /home/z/my-project/upload/creds.txt | tr -d '\r\n '; }

if git -C "$BH" rev-parse HEAD >/dev/null 2>&1; then
  echo "OK: blackhornet present $(git -C "$BH" rev-parse --short HEAD)"
  exit 0
fi
rm -rf "$BH"
# (2) bare lokal
if [ -d "$BARE" ] && git -C "$BARE" rev-parse HEAD >/dev/null 2>&1; then
  if git clone -q "$BARE" "$BH" 2>/dev/null; then
    git -C "$BH" remote remove origin 2>/dev/null
    echo "OK: blackhornet restored from local bare $(git -C "$BH" rev-parse --short HEAD)"
    exit 0
  fi
fi
# (3) network fallback (1 attempt each, sanitized)
CB=$(tok "$CB_LINE"); GH3=$(tok "$GH3_LINE")
for url in "https://mulkymalikuldhr:$CB@codeberg.org/mulkymalikuldhr/blackhornet.git" \
           "https://x-access-token:$GH3@github.com/mulkymalikuldhaher/blackhornet.git"; do
  if timeout 120 git clone -q "$url" "$BH" 2>/tmp/rbh_err; then
    git -C "$BH" remote remove origin 2>/dev/null
    # refresh bare mirror
    rm -rf "$BARE"; git clone -q --bare "$BH" "$BARE" 2>/dev/null
    echo "OK: blackhornet cloned from network $(git -C "$BH" rev-parse --short HEAD)"
    exit 0
  fi
done
echo "FAIL: blackhornet restore gagal (semua sumber)"
exit 1
