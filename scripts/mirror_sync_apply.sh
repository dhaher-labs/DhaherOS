#!/usr/bin/env bash
# mirror_sync_apply.sh — push konsisten ke SEMUA remote (Job sync-apply 15-menit).
# Task ID: 21 (setup 2026-11-05 04:55).
#
# Prinsip keamanan (NON-NEGOTIABLE):
#   1. TIDAK ADA --force. Push normal saja: git menolak non-fast-forward secara alami.
#   2. Pre-check: remote main harus MISSING atau ancestor dari lokal (divergence -> SKIP + ALERT).
#   3. Tag: hanya dipush bila MISSING di remote. Tag beda isi -> ALERT, TIDAK ditimpa.
#   4. Setelah push: verifikasi ls-remote ulang; gagal verifikasi -> ALERT.
#   5. Token dibaca via awk dari creds file, TIDAK PERNAH di-echo/print.
#   6. Gate GitLab: remote disabled di registry sampai repo lama 84098045 = 404.
set -u
PROJ=/home/z/my-project
REG="$PROJ/remote_registry.json"
LOG="$PROJ/mirror_sync.log"
TS=$(TZ='Asia/Shanghai' date +'%F %T %z')

eval "$(python3 - <<PY
import json
d = json.load(open("$REG"))
print(f'REPO={json.dumps(d["local_repo"])}')
print(f'BRANCH={json.dumps(d["primary_branch"])}')
print(f'TAGS={json.dumps(" ".join(d["protected_tags"]))}')
PY
)"

LOCAL_MAIN=$(git -C "$REPO" rev-parse "$BRANCH" 2>/dev/null || echo "NONE")
if [ "$LOCAL_MAIN" = "NONE" ]; then
  echo "sync-apply: ABORT — lokal $BRANCH tidak ada"; exit 1
fi

python3 - "$REG" > /tmp/apply_rows.$$ <<PY
import json, sys
d = json.load(open(sys.argv[1]))
for r in d["remotes"]:
    print("\t".join([r["id"], r["owner"], r["repo"],
        "1" if r.get("enabled") else "0", str(r["token_line"]),
        r["creds_file"], r["push_url_template"]]))
PY

pushed=0; skipped=0; alerts=0; insync=0
while IFS=$'\t' read -r RID OWNER REPO_NAME ENABLED TOKEN_LINE CREDS_FILE TEMPLATE; do
  if [ "$ENABLED" != "1" ]; then
    echo "[$TS] apply $RID: SKIP_GATE (disabled di registry)" >> "$LOG"
    skipped=$((skipped+1)); continue
  fi
  FULL_CREDS="$PROJ/$CREDS_FILE"
  TOKEN=$(awk -v ln="$TOKEN_LINE" 'NR==ln' "$FULL_CREDS" | tr -d '\r')
  URL="$TEMPLATE"; URL=${URL//\{TOKEN\}/$TOKEN}; URL=${URL//\{owner\}/$OWNER}; URL=${URL//\{repo\}/$REPO_NAME}
  req=("refs/heads/$BRANCH"); for t in $TAGS; do req+=("refs/tags/$t" "refs/tags/$t^{}"); done
  out=$(timeout 25 git ls-remote "$URL" "${req[@]}" 2>&1); rc=$?
  if [ $rc -ne 0 ]; then
    echo "[$TS] apply $RID: ALERT UNREACHABLE (rc=$rc)" >> "$LOG"
    alerts=$((alerts+1)); continue
  fi
  RMAIN=$(echo "$out" | awk -v b="refs/heads/$BRANCH" '$2==b{print $1}')

  # --- Pre-check main: fast-forwardable? ---
  push_main=0
  if [ -z "$RMAIN" ]; then
    push_main=1   # remote belum punya branch -> push biasa
  elif [ "$RMAIN" = "$LOCAL_MAIN" ]; then
    push_main=0
  else
    # object remote ada di lokal? (kemungkinan besar ya karena mirror satu garis sejarah)
    if git -C "$REPO" cat-file -e "$RMAIN^{commit}" 2>/dev/null; then
      if git -C "$REPO" merge-base --is-ancestor "$RMAIN" "$LOCAL_MAIN" 2>/dev/null; then
        push_main=1   # fast-forward murni
      else
        echo "[$TS] apply $RID: ALERT main DIVERGED (remote=$RMAIN bukan ancestor lokal=$LOCAL_MAIN) -> SKIP, butuh analisis agent" >> "$LOG"
        alerts=$((alerts+1)); continue
      fi
    else
      # Object tak dikenal lokal: fetch satu sha utk verifikasi (tanpa menyentuh worktree)
      if git -C "$REPO" fetch --quiet "$URL" "$RMAIN" 2>/dev/null && \
         git -C "$REPO" merge-base --is-ancestor "$RMAIN" "$LOCAL_MAIN" 2>/dev/null; then
        push_main=1
      else
        echo "[$TS] apply $RID: ALERT main TAK DIKENAL/diverged (remote=$RMAIN) -> SKIP" >> "$LOG"
        alerts=$((alerts+1)); continue
      fi
    fi
  fi

  # --- Tag: hanya yang MISSING ---
  push_refs=()
  [ "$push_main" = "1" ] && push_refs+=("refs/heads/$BRANCH:refs/heads/$BRANCH")
  for t in $TAGS; do
    ROBJ=$(echo "$out" | awk -v r="refs/tags/$t" '$2==r{print $1}')
    if [ -z "$ROBJ" ]; then
      push_refs+=("refs/tags/$t:refs/tags/$t")
    else
      RPEEL=$(echo "$out" | awk -v r="refs/tags/$t^{}" '$2==r{print $1}')
      LC=$(git -C "$REPO" rev-parse "$t^{}" 2>/dev/null || git -C "$REPO" rev-parse "$t" 2>/dev/null)
      if [ "${RPEEL:-$ROBJ}" != "$LC" ]; then
        echo "[$TS] apply $RID: ALERT tag $t beda isi (remote=${RPEEL:-$ROBJ} lokal=$LC) -> TIDAK ditimpa" >> "$LOG"
        alerts=$((alerts+1))
      fi
    fi
  done

  if [ ${#push_refs[@]} -eq 0 ]; then
    insync=$((insync+1))
    echo "[$TS] apply $RID: IN_SYNC (tidak ada aksi)" >> "$LOG"
    continue
  fi
  pout=$(timeout 90 git -C "$REPO" push "$URL" "${push_refs[@]}" 2>&1); prc=$?
  if [ $prc -ne 0 ]; then
    echo "[$TS] apply $RID: ALERT PUSH GAGAL (rc=$prc): $(echo "$pout" | grep -v -i 'token\|http' | head -c 150)" >> "$LOG"
    alerts=$((alerts+1)); continue
  fi
  # Verifikasi pasca-push
  vout=$(timeout 25 git ls-remote "$URL" "${req[@]}" 2>&1); vrc=$?
  vmain=$(echo "$vout" | awk -v b="refs/heads/$BRANCH" '$2==b{print $1}')
  if [ $vrc -eq 0 ] && [ "$vmain" = "$LOCAL_MAIN" ]; then
    pushed=$((pushed+1))
    echo "[$TS] apply $RID: PUSHED+VERIFIED main=$LOCAL_MAIN refs=${push_refs[*]}" >> "$LOG"
  else
    echo "[$TS] apply $RID: ALERT verifikasi pasca-push GAGAL (vrc=$vrc, main=$vmain)" >> "$LOG"
    alerts=$((alerts+1))
  fi
done < /tmp/apply_rows.$$
rm -f /tmp/apply_rows.$$

echo "[$TS] apply SUMMARY: pushed=$pushed insync=$insync skipped=$skipped alerts=$alerts" >> "$LOG"
echo "sync-apply: pushed=$pushed insync=$insync skipped=$skipped alerts=$alerts (log: $LOG)"
