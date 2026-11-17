#!/usr/bin/env bash
# repo_audit.sh — audit konsistensi mirror blackhornet (per jam)
# Memeriksa: (1) drift sha main & tag v7.0.0 di semua remote; (2) metadata
# deskripsi & topics vs kanonik repo_meta.json; (3) kelengkapan file kunci
# (README, CHANGELOG, LICENSE, CI); hasil -> mirror_audit.json + verdict 1 baris.
# KEAMANAN: token hanya shell var, tidak pernah di-print.
set -u
CRED="/home/z/my-project/credentials/repo credential.txt"
REPO=/home/z/blackhornet
META=/home/z/my-project/scripts/repo_meta.json
OUT=/home/z/my-project/mirror_audit.json

mapfile -t GHT < <(grep -o 'github_pat_[A-Za-z0-9_]*' "$CRED")
T_GH2="${GHT[1]:-}"; T_GH3="${GHT[2]:-}"; T_GH4="${GHT[3]:-}"
T_CB=$(awk '/^Codeberg token/{getline; gsub(/\r$/,""); gsub(/^[ \t]+|[ \t]+$/,""); print}' "$CRED" | head -1)

local_main=$(git -C "$REPO" rev-parse main 2>/dev/null || echo "")
local_tagc=$(git -C "$REPO" rev-parse 'v7.0.0^{commit}' 2>/dev/null || echo "")
CANON_DESC=$(python3 -c "import json;print(json.load(open('$META'))['description'])")
CANON_TOPICS=$(python3 -c "import json;print(','.join(sorted(json.load(open('$META'))['topics'])))")

# file kunci repo
HAS_README=$([ -f "$REPO/README.md" ] && echo yes || echo no)
HAS_CHANGELOG=$([ -f "$REPO/CHANGELOG.md" ] && echo yes || echo no)
HAS_LICENSE=$([ -n "$(ls "$REPO"/LICENSE* 2>/dev/null)" ] && echo yes || echo no)
HAS_CI=$([ -d "$REPO/.github/workflows" ] && echo gh-workflows || echo none)

audit_repo() { # $1=platform $2=identitas $3=fn-check
  "$3" "$2"
}

check_gh() { # $1=owner (pakai T token sesuai owner via case)
  local owner="$1" tok c body d t
  case "$owner" in
    mulkymalikuldhrs) tok="$T_GH2" ;;
    mulkymalikuldhaher) tok="$T_GH3" ;;
    dhaher-labs) tok="$T_GH4" ;;
  esac
  body=$(curl -s --max-time 15 -H "Authorization: Bearer $tok" "https://api.github.com/repos/$owner/blackhornet")
  d=$(printf '%s' "$body" | python3 -c "import json,sys;print(json.load(sys.stdin).get('description',''))" 2>/dev/null)
  t=$(printf '%s' "$body" | python3 -c "import json,sys;print(','.join(sorted(json.load(sys.stdin).get('topics',[]))))" 2>/dev/null)
  [ "$d" = "$CANON_DESC" ] && DESC_OK=yes || DESC_OK=no
  [ "$t" = "$CANON_TOPICS" ] && TOP_OK=yes || TOP_OK=no
  printf '{"platform":"github","repo":"%s/blackhornet","desc_match":"%s","topics_match":"%s"}' "$owner" "$DESC_OK" "$TOP_OK"
}

check_cb() {
  local body d t
  body=$(curl -s --max-time 15 -H "Authorization: token $T_CB" "https://codeberg.org/api/v1/repos/mulkymalikuldhr/blackhornet")
  d=$(printf '%s' "$body" | python3 -c "import json,sys;print(json.load(sys.stdin).get('description',''))" 2>/dev/null)
  [ "$d" = "$CANON_DESC" ] && DESC_OK=yes || DESC_OK=no
  printf '{"platform":"codeberg","repo":"mulkymalikuldhr/blackhornet","desc_match":"%s","topics_match":"n/a"}' "$DESC_OK"
}

drift_gh() { # $1=url-git $2=label
  local r rm rt
  r=$(git ls-remote "$1" 2>/dev/null)
  rm=$(printf '%s\n' "$r" | awk '$2=="refs/heads/main"{print $1}')
  rt=$(printf '%s\n' "$r" | awk '$2=="refs/tags/v7.0.0^{}"{print $1}')
  [ -z "$rt" ] && rt=$(printf '%s\n' "$r" | awk '$2=="refs/tags/v7.0.0"{print $1}')
  [ "$rm" = "$local_main" ] && [ "$rt" = "$local_tagc" ] && echo sync || echo "DRIFT(main=${rm:-none},tag=${rt:-none})"
}

R1=$(drift_gh "https://x-access-token:${T_GH2}@github.com/mulkymalikuldhrs/blackhornet.git")
R2=$(drift_gh "https://x-access-token:${T_GH3}@github.com/mulkymalikuldhaher/blackhornet.git" )
R3=$(drift_gh "https://x-access-token:${T_GH4}@github.com/dhaher-labs/blackhornet.git")
R4=$(drift_gh "https://mulkymalikuldhr:${T_CB}@codeberg.org/mulkymalikuldhr/blackhornet.git")

M1=$(check_gh mulkymalikuldhrs)
M2=$(check_gh mulkymalikuldhaher)
M3=$(check_gh dhaher-labs)
M4=$(check_cb)

python3 - "$OUT" <<PY
import json,sys
audit = {
  "timestamp": "$(TZ='Asia/Shanghai' date +'%F %T %z')",
  "local": {"main": "$local_main", "tag_v7.0.0_commit": "$local_tagc"},
  "files": {"README": "$HAS_README", "CHANGELOG": "$HAS_CHANGELOG", "LICENSE": "$HAS_LICENSE", "ci": "$HAS_CI"},
  "drift": {
    "gh:mulkymalikuldhrs": "$R1",
    "gh:mulkymalikuldhaher": "$R2",
    "gh:dhaher-labs": "$R3",
    "codeberg": "$R4",
    "gitlab": "pending-deletion (Job 476769)"
  },
  "metadata": [$M1,$M2,$M3,$M4]
}
json.dump(audit, open(sys.argv[1],"w"), indent=2)
PY

DRIFTS=$(printf '%s\n%s\n%s\n%s' "$R1" "$R2" "$R3" "$R4" | grep -c 'DRIFT\|none' || true)
META_OK=$(printf '%s\n%s\n%s\n%s' "$M1" "$M2" "$M3" "$M4" | grep -c '"desc_match":"no"' || true)
if [ "$DRIFTS" = "0" ] && [ "$META_OK" = "0" ]; then
  echo "AUDIT OK: 4/4 remote sinkron, metadata konsisten (lokal main ${local_main:0:12}, tag ${local_tagc:0:12})"
else
  echo "AUDIT TEMUAN: drift=$DRIFTS meta_mismatch=$META_OK — lihat mirror_audit.json"
fi
