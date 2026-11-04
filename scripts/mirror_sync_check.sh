#!/usr/bin/env bash
# mirror_sync_check.sh — READ-ONLY multi-remote drift detector (Job sync-watch 5-menit).
# Task ID: 21 (setup 2026-11-05 04:55; revisi sama hari: fix path-spasi & tag-peel compare).
#
# Bandingkan SHA main + tag terproteksi antara repo lokal (registry: local_repo)
# dengan SEMUA remote enabled di remote_registry.json.
# TIDAK push, TIDAK fetch, TIDAK ubah repo — output: state JSON + 1 baris ringkas.
#
# Status per remote: IN_SYNC | DRIFT | UNREACHABLE | SKIP_GATE
# Keamanan: token dibaca via awk dari creds file, TIDAK PERNAH di-echo.
set -u
PROJ=/home/z/my-project
REG="$PROJ/remote_registry.json"
STATE="$PROJ/remote_sync_state.json"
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

# Bangun daftar remote utk python (encoded agar aman terhadap spasi)
python3 - "$REG" > /tmp/remote_rows.$$ <<PY
import json, sys
d = json.load(open(sys.argv[1]))
for r in d["remotes"]:
    print("\t".join([
        r["id"], r["host"], r["owner"], r["repo"],
        "1" if r.get("enabled") else "0",
        str(r["token_line"]), r["creds_file"], r["auth_style"],
        r["push_url_template"],
    ]))
PY

overall="IN_SYNC"
alerts=0
declare -a ROWS_JSON=()

while IFS=$'\t' read -r RID HOST OWNER REPO_NAME ENABLED TOKEN_LINE CREDS_FILE AUTH_STYLE TEMPLATE; do
  if [ "$ENABLED" != "1" ]; then
    ROWS_JSON+=("$(python3 -c "import json;print(json.dumps({'id':'$RID','status':'SKIP_GATE'}))")")
    echo "[$TS] sync-check $RID: SKIP_GATE" >> "$LOG"
    continue
  fi
  FULL_CREDS="$PROJ/$CREDS_FILE"
  TOKEN=$(awk -v ln="$TOKEN_LINE" 'NR==ln' "$FULL_CREDS" | tr -d '\r')
  URL="$TEMPLATE"
  URL=${URL//\{TOKEN\}/$TOKEN}
  URL=${URL//\{owner\}/$OWNER}
  URL=${URL//\{repo\}/$REPO_NAME}
  # minta main + tag + peeled (^{}) secara eksplisit; peel tidak muncul bila tak diminta
  req=("refs/heads/$BRANCH"); for t in $TAGS; do req+=("refs/tags/$t" "refs/tags/$t^{}"); done
  out=$(timeout 25 git ls-remote "$URL" "${req[@]}" 2>&1); rc=$?
  if [ $rc -ne 0 ]; then
    ROWS_JSON+=("$(python3 -c "import json;print(json.dumps({'id':'$RID','status':'UNREACHABLE'}))")")
    overall="DEGRADED"; alerts=$((alerts+1))
    echo "[$TS] sync-check $RID: UNREACHABLE (rc=$rc)" >> "$LOG"
    continue
  fi
  # Parse ref -> sha
  RMAIN=$(echo "$out" | awk -v b="refs/heads/$BRANCH" '$2==b{print $1}')
  [ -z "$RMAIN" ] && RMAIN="MISSING"
  drift=""
  [ "$RMAIN" != "$LOCAL_MAIN" ] && drift="main($RMAIN!=$LOCAL_MAIN)"
  for t in $TAGS; do
    LC=$(git -C "$REPO" rev-parse "$t^{}" 2>/dev/null || git -C "$REPO" rev-parse "$t" 2>/dev/null || echo "MISSING")
    ROBJ=$(echo "$out" | awk -v r="refs/tags/$t" '$2==r{print $1}')
    RPEEL=$(echo "$out" | awk -v r="refs/tags/$t^{}" '$2==r{print $1}')
    RCMP=${RPEEL:-$ROBJ}
    [ -z "$RCMP" ] && RCMP="MISSING"
    if [ "$RCMP" != "$LC" ]; then
      drift="$drift tag_$t($RCMP!=$LC)"
    fi
  done
  drift=${drift# }
  if [ -n "$drift" ]; then
    ROWS_JSON+=("$(python3 -c "import json;print(json.dumps({'id':'$RID','status':'DRIFT','detail':'''$drift'''}))")")
    overall="DRIFT"; alerts=$((alerts+1))
    echo "[$TS] sync-check $RID: DRIFT $drift" >> "$LOG"
  else
    ROWS_JSON+=("$(python3 -c "import json;print(json.dumps({'id':'$RID','status':'IN_SYNC'}))")")
    echo "[$TS] sync-check $RID: IN_SYNC main=$LOCAL_MAIN" >> "$LOG"
  fi
done < /tmp/remote_rows.$$
rm -f /tmp/remote_rows.$$

python3 - "$STATE" "$TS" "$BRANCH" "$LOCAL_MAIN" "$overall" "$alerts" "${ROWS_JSON[@]}" <<PY
import json, sys, os
state_path, ts, branch, lmain, overall, alerts = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4], sys.argv[5], int(sys.argv[6])
rows = [json.loads(x) for x in sys.argv[7:]]
tags = {}
for t in "$TAGS".split():
    c = os.popen(f"git -C {'$REPO'} rev-parse {t}^{{}} 2>/dev/null || git -C {'$REPO'} rev-parse {t}").read().strip()
    tags[t] = c
doc = {"updated": ts, "local_branch": branch, "local_main": lmain, "local_tags": tags,
       "overall": overall, "alerts": alerts,
       "remotes": {r["id"]: {k: v for k, v in r.items() if k != "id"} for r in rows}}
tmp = state_path + ".tmp"
open(tmp, "w").write(json.dumps(doc))
os.replace(tmp, state_path)
PY
echo "sync-watch: overall=$overall alerts=$alerts main=$LOCAL_MAIN (detail: $STATE)"
