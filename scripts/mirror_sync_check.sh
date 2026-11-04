#!/usr/bin/env bash
# mirror_sync_check.sh — READ-ONLY multi-remote drift detector (Job sync-watch 5-menit).
# Task ID: 21 (setup 2026-11-05 04:55).
#
# Fungsi: bandingkan SHA main + tag terproteksi antara /home/z/blackhornet (lokal)
# dengan SEMUA remote enabled di /home/z/my-project/remote_registry.json.
# TIDAK push, TIDAK fetch, TIDAK ubah apa pun — output: state JSON + 1 baris ringkas.
#
# Output:
#   /home/z/my-project/remote_sync_state.json  (timestamp, local shas, per-remote status)
#   stdout: 1 baris ringkas utk cron report.
#
# Status per remote: IN_SYNC | DRIFT | UNREACHABLE | SKIP(gate)
set -u
PROJ=/home/z/my-project
REG="$PROJ/remote_registry.json"
STATE="$PROJ/remote_sync_state.json"
LOG="$PROJ/mirror_sync.log"
REPO="$PROJ/blackhornet"   # fallback; dibaca ulang dari registry
REPO=$(python3 -c "import json;d=json.load(open('$REG'));print(d['local_repo'])")
BRANCH=$(python3 -c "import json;d=json.load(open('$REG'));print(d['primary_branch'])")
TS=$(TZ='Asia/Shanghai' date +'%F %T %z')

LOCAL_MAIN=$(git -C "$REPO" rev-parse "$BRANCH" 2>/dev/null || echo "NONE")
# Tag: annotated di-peel ke commit utk perbandingan
LOCAL_TAGS=$(python3 -c "import json;print(' '.join(json.load(open('$REG'))['protected_tags']))")
LOCAL_TAG_SUMMARY=""
for t in $LOCAL_TAGS; do
  c=$(git -C "$REPO" rev-parse "$t^{}" 2>/dev/null || git -C "$REPO" rev-parse "$t" 2>/dev/null || echo "MISSING")
  LOCAL_TAG_SUMMARY="$LOCAL_TAG_SUMMARY $t=$c"
done

CREDS_DIR="$PROJ"
overall="IN_SYNC"
entries=""
alerts=0

N=$(python3 -c "import json;print(len(json.load(open('$REG'))['remotes']))")
for ((i=0; i<N; i++)); do
  read -r RID HOST OWNER ENABLED TOKEN_LINE CREDS_FILE AUTH_STYLE TEMPLATE <<< $(python3 - "$i" <<PY
import json
d=json.load(open("$REG"))["remotes"][$i]
print(d["id"], d["host"], d["owner"], str(d["enabled"]).lower(), d["token_line"], d["creds_file"], d["auth_style"])
PY
)
  REPO_NAME=$(python3 -c "import json;print(json.load(open('$REG'))['remotes'][$i]['repo'])")
  if [ "$ENABLED" != "true" ]; then
    entries="$entries \"$RID\": {\"status\": \"SKIP_GATE\"},"
    continue
  fi
  FULL_CREDS="$CREDS_DIR/$CREDS_FILE"
  TOKEN=$(awk -v ln="$TOKEN_LINE" 'NR==ln' "$FULL_CREDS" | tr -d '\r')
  URL=$(python3 - "$i" <<PY
import json
d=json.load(open("$REG"))["remotes"][$i]
print(d["push_url_template"].replace("{TOKEN}","TOKEN_PLACEHOLDER").replace("{owner}",d["owner"]).replace("{repo}",d["repo"]))
PY
)
  # Sisipkan token tanpa pernah menampilkannya
  URL=${URL/TOKEN_PLACEHOLDER/$TOKEN}
  out=$(timeout 25 git ls-remote "$URL" "refs/heads/$BRANCH" $LOCAL_TAGS 2>&1) 
  rc=$?
  if [ $rc -ne 0 ]; then
    entries="$entries \"$RID\": {\"status\": \"UNREACHABLE\"},"
    overall="DEGRADED"; alerts=$((alerts+1))
    echo "[$TS] sync-check $RID: UNREACHABLE (rc=$rc)" >> "$LOG"
    continue
  fi
  RMAIN=$(echo "$out" | awk -v b="refs/heads/$BRANCH" '$2==b{print $1}')
  [ -z "$RMAIN" ] && RMAIN="MISSING"
  drift=""
  [ "$RMAIN" != "$LOCAL_MAIN" ] && drift="main($RMAIN!=$LOCAL_MAIN)"
  tagdetail=""
  for t in $LOCAL_TAGS; do
    LC=$(echo "$LOCAL_TAG_SUMMARY" | tr ' ' '\n' | awk -F= -v T="$t" '$1==T{print $2}')
    RC=$(echo "$out" | awk -v r="refs/tags/$t" 'END{}{if($2==r)print $1}' | head -n1)
    RCP=$(echo "$out" | awk -v r="refs/tags/$t^{}" '{if($2==r)print $1}' | head -n1)
    [ -z "$RC" ] && RC="MISSING"
    CMP_R=${RCP:-$RC}; [ -z "$CMP_R" ] || [ "$CMP_R" = "MISSING" ] && CMP_R=$RC
    if [ "$CMP_R" != "$LC" ]; then
      drift="$drift tag_$t($CMP_R!=$LC)"
      tagdetail="$tagdetail $t=remote:$CMP_R/local:$LC"
    fi
  done
  if [ -n "$drift" ]; then
    entries="$entries \"$RID\": {\"status\": \"DRIFT\", \"detail\": \"${drift# }\"},"
    overall="DRIFT"; alerts=$((alerts+1))
    echo "[$TS] sync-check $RID: DRIFT ${drift# }" >> "$LOG"
  else
    entries="$entries \"$RID\": {\"status\": \"IN_SYNC\"},"
    echo "[$TS] sync-check $RID: IN_SYNC main=$LOCAL_MAIN" >> "$LOG"
  fi
done

# Tulis state JSON atomik (entries diakhiri koma -> buang koma terakhir)
ENTRIES_CLEAN=${entries%,}
cat > "$STATE.tmp" <<EOF
{"updated": "$TS", "local_branch": "$BRANCH", "local_main": "$LOCAL_MAIN", "local_tags": "${LOCAL_TAG_SUMMARY# }", "overall": "$overall", "alerts": $alerts, "remotes": {$ENTRIES_CLEAN}}
EOF
mv "$STATE.tmp" "$STATE"
echo "sync-watch: overall=$overall alerts=$alerts main=$LOCAL_MAIN (detail: $STATE)"
