#!/usr/bin/env bash
# repo_mirror_sync.sh — mirror & sinkronisasi blackhornet ke SEMUA remote
# Task ID: 21 (2026-11-05). Kebijakan: TANPA force-push; verifikasi ls-remote
# wajib setelah push; token TIDAK PERNAH di-print/disimpan di .git/config.
#
# Pemakaian:
#   repo_mirror_sync.sh check   # bandingkan sha lokal vs semua remote (read-only)
#   repo_mirror_sync.sh push    # push main + v7.0.0 ke remote yang tertinggal, lalu verifikasi
#   repo_mirror_sync.sh meta    # sinkron deskripsi/topics/keywords dari repo_meta.json
#   repo_mirror_sync.sh all     # check -> push -> meta -> verifikasi akhir
set -u
CRED="/home/z/my-project/credentials/repo credential.txt"
CRED2="/home/z/my-project/credentials/creds.txt"
REPO=/home/z/blackhornet
LOG=/home/z/my-project/mirror_sync.log
META=/home/z/my-project/scripts/repo_meta.json

# --- tokens (hanya di memori proses ini) ---
mapfile -t GHT < <(grep -o 'github_pat_[A-Za-z0-9_]*' "$CRED")
T_GH1="${GHT[0]:-}"                 # 366d -> akun mulkymalikuldhaher (git push OK)
T_GH2="${GHT[1]:-}"                 # akun mulkymalikuldhrs
T_GH3="${GHT[2]:-}"                 # akun mulkymalikuldhaher (API meta OK)
T_GH4="${GHT[3]:-}"                 # org dhaher-labs
[ -z "$T_GH2" ] && T_GH2=$(awk 'NR==14' "$CRED2")
T_CB=$(awk '/^Codeberg token/{getline; gsub(/\r$/,""); gsub(/^[ \t]+|[ \t]+$/,""); print}' "$CRED" | head -1)

U_GH2="https://x-access-token:${T_GH2}@github.com/mulkymalikuldhrs/blackhornet.git"
U_GH1="https://x-access-token:${T_GH1}@github.com/mulkymalikuldhaher/blackhornet.git"
U_ORG="https://x-access-token:${T_GH4}@github.com/dhaher-labs/blackhornet.git"
U_CB="https://mulkymalikuldhr:${T_CB}@codeberg.org/mulkymalikuldhr/blackhornet.git"
U_CB_ORG="https://mulkymalikuldhr:${T_CB}@codeberg.org/Dhaher-Labs/blackhornet.git"

# URL bersih (tanpa token) utk remotes bernama di repo lokal
CLEAN_GH2="https://github.com/mulkymalikuldhrs/blackhornet.git"
CLEAN_GH1="https://github.com/mulkymalikuldhaher/blackhornet.git"
CLEAN_ORG="https://github.com/dhaher-labs/blackhornet.git"
CLEAN_CB="https://codeberg.org/mulkymalikuldhr/blackhornet.git"
CLEAN_CB_ORG="https://codeberg.org/Dhaher-Labs/blackhornet.git"

beat() { echo "[$(TZ='Asia/Shanghai' date +'%F %T %z')] $*" >> "$LOG"; }
out()  { echo "$*"; }

local_main=$(git -C "$REPO" rev-parse main 2>/dev/null || echo "")
local_tagc=$(git -C "$REPO" rev-parse 'v7.0.0^{commit}' 2>/dev/null || echo "")

# ls-remote aman: output hanya sha+ref (tanpa URL ber-token)
lsr() { git ls-remote "$1" 2>/dev/null; }

remote_state() { # $1=url $2=label; set R_MAIN R_TAGC R_RAW
  local r
  r=$(lsr "$1")
  R_MAIN=$(printf '%s\n' "$r" | awk '$2=="refs/heads/main"{print $1}')
  R_RAW=$(printf '%s\n' "$r" | awk '$2=="refs/tags/v7.0.0"{print $1}')
  R_TAGC=$(printf '%s\n' "$r" | awk '$2=="refs/tags/v7.0.0^{}"{print $1}')
  [ -z "$R_TAGC" ] && [ -n "$R_RAW" ] && R_TAGC="$R_RAW"   # lightweight tag
  return 0
}

drift_line() { # label
  local label="$1" m="OK" t="OK"
  [ "$R_MAIN" != "$local_main" ] && m="DRIFT"
  [ "$R_TAGC" != "$local_tagc" ] && t="DRIFT"
  [ -z "$R_MAIN" ] && m="EMPTY"
  [ -z "$R_TAGC" ] && t="EMPTY"
  printf '%-26s main=%s tag=%s (remote main %s)\n' "$label" "$m" "$t" "${R_MAIN:-none}"
}

cmd_check() {
  out "== CHECK mirror blackhornet $(TZ='Asia/Shanghai' date +'%F %T') =="
  out "lokal: main=$local_main tagcommit=$local_tagc"
  for spec in "$U_GH2|gh:mulkymalikuldhrs" "$U_GH1|gh:mulkymalikuldhaher" "$U_ORG|gh:dhaher-labs(org)" "$U_CB|codeberg:mulkymalikuldhr"; do
    url="${spec%%|*}"; label="${spec##*|}"
    if remote_state "$url" "$label"; then drift_line "$label"; else out "$label  TIDAK TERJANGKAU (auth/jaringan)"; fi
  done
}

push_one() { # $1=url $2=label
  local url="$1" label="$2" rc
  remote_state "$url" "$label" || { out "$label: tak terjangkau, skip push"; return 1; }
  if [ "$R_MAIN" = "$local_main" ] && [ "$R_TAGC" = "$local_tagc" ]; then
    out "$label: sudah sinkron"
    return 0
  fi
  if [ -n "$R_MAIN" ] && [ "$R_MAIN" != "$local_main" ] && ! git -C "$REPO" merge-base --is-ancestor "$R_MAIN" "$local_main" 2>/dev/null; then
    out "$label: KONFLIK/d telah divergen (remote $R_MAIN) — TIDAK di-force, perlu tinjauan"
    beat "ALERT $label divergen (remote main ${R_MAIN:0:12}) — no force-push, perlu tinjauan"
    return 2
  fi
  rc=0
  for i in 1 2 3; do
    if git -C "$REPO" push "$url" main v7.0.0 >/dev/null 2>&1; then break; fi
    rc=1; sleep 8
  done
  if [ "$rc" = "0" ]; then
    remote_state "$url" "$label"
    if [ "$R_MAIN" = "$local_main" ] && [ "$R_TAGC" = "$local_tagc" ]; then
      out "$label: PUSH OK + terverifikasi (main ${R_MAIN:0:12}, tag ${R_TAGC:0:12})"
      beat "PUSH OK $label main=${R_MAIN:0:12} tag=${R_TAGC:0:12}"
    else
      out "$label: push terkirim tapi VERIFIKASI GAGAL"; beat "ALERT $label verifikasi pasca-push gagal"; rc=1
    fi
  else
    out "$label: PUSH GAGAL setelah retry"; beat "ALERT $label push gagal 3x"; rc=1
  fi
  return "$rc"
}

cmd_push() {
  out "== PUSH mirror $(TZ='Asia/Shanghai' date +'%F %T') =="
  local fail=0
  push_one "$U_GH2" "gh:mulkymalikuldhrs"      || fail=1
  push_one "$U_GH1" "gh:mulkymalikuldhaher"    || fail=1
  push_one "$U_ORG" "gh:dhaher-labs(org)"      || fail=1
  push_one "$U_CB"  "codeberg:mulkymalikuldhr" || fail=1
  push_one "$U_CB_ORG" "codeberg:Dhaher-Labs(org)" || fail=1
  # remotes bernama (URL bersih, tanpa token) untuk wiring manual
  ensure_remote gh-uldhrs    "$CLEAN_GH2"
  ensure_remote gh-uldaher   "$CLEAN_GH1"
  ensure_remote gh-org       "$CLEAN_ORG"
  ensure_remote codeberg     "$CLEAN_CB"
  ensure_remote codeberg-org "$CLEAN_CB_ORG"
  return "$fail"
}

ensure_remote() { # $1=nama $2=url-bersih
  if git -C "$REPO" remote get-url "$1" >/dev/null 2>&1; then
    git -C "$REPO" remote set-url "$1" "$2"
  else
    git -C "$REPO" remote add "$1" "$2"
  fi
}

meta_gh() { # $1=token $2=owner $3=label
  python3 - "$META" <<'PY'
import json,sys
m=json.load(open(sys.argv[1]))
print(json.dumps({"description":m["description"],"homepage":m.get("homepage","")}))
PY
  local body
  body=$(python3 -c "import json;m=json.load(open('$META'));print(json.dumps({'description':m['description'],'homepage':m.get('homepage','')}))")
  local topics
  topics=$(python3 -c "import json;m=json.load(open('$META'));print(json.dumps({'names':m['topics']}))")
  local c1 c2
  c1=$(curl -s -o /dev/null -w '%{http_code}' --max-time 15 -X PATCH -H "Authorization: Bearer $1" -H "Accept: application/vnd.github+json" -d "$body" "https://api.github.com/repos/$2/blackhornet")
  c2=$(curl -s -o /dev/null -w '%{http_code}' --max-time 15 -X PUT -H "Authorization: Bearer $1" -H "Accept: application/vnd.github+json" -d "$topics" "https://api.github.com/repos/$2/blackhornet/topics")
  out "meta $2: desc=HTTP $c1 topics=HTTP $c2"
}

meta_cb() {
  local body c
  body=$(python3 -c "import json;m=json.load(open('$META'));print(json.dumps({'description':m['description'],'website':m.get('homepage','')}))")
  c=$(curl -s -o /dev/null -w '%{http_code}' --max-time 15 -X PATCH -H "Authorization: token $T_CB" -H "Content-Type: application/json" -d "$body" "https://codeberg.org/api/v1/repos/mulkymalikuldhr/blackhornet")
  out "meta codeberg: HTTP $c"
}

cmd_meta() {
  out "== META sync $(TZ='Asia/Shanghai' date +'%F %T') =="
  meta_gh "$T_GH2" "mulkymalikuldhrs"
  meta_gh "$T_GH3" "mulkymalikuldhaher"
  meta_gh "$T_GH4" "dhaher-labs"
  meta_cb
  beat "META sync dijalankan (github x3 + codeberg); gitlab menunggu 404 (Job 476769)"
}

case "${1:-all}" in
  check) cmd_check ;;
  push)  cmd_push ;;
  meta)  cmd_meta ;;
  all)   cmd_check; cmd_push; cmd_meta; beat "=== mirror all selesai ===" ;;
  *) echo "pemakaian: $0 {check|push|meta|all}"; exit 1 ;;
esac
