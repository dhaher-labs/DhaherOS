#!/usr/bin/env bash
# push_dhaheros.sh — push repo utama DhaherOS (my-project, mirror bh.git) ke 5 remote DhaherOS
# Mandat pemilik 2026-11-17: "clear dan pisah credentials dan env dulu, kemudian push"
# (lanjutan task tertunda Task 52: "push commit run-59 ke 5 remotes DhaherOS + ls-remote verify").
#
# Kebijakan (diwarisi push_all.sh / repo_mirror_sync.sh):
#   - token dibaca dari credentials/creds.txt (0600), HANYA di memori proses ini,
#     TIDAK pernah di-print dan TIDAK disimpan di .git/config;
#   - TANPA force-push: remote divergen = ALERT + skip (perlu tinjauan pemilik);
#   - verifikasi ls-remote WAJIB setelah push;
#   - output selalu di-sanitize (tanpa token, URL redacted).
#
# Pemakaian:
#   push_dhaheros.sh check   # ls-remote semua remote + status drift (read-only)
#   push_dhaheros.sh push    # push main ke remote yang tertinggal + verify
#   push_dhaheros.sh all     # check -> push
set -u
CRED=/home/z/my-project/credentials/creds.txt
REPO=/home/z/my-project
LOG=/home/z/my-project/mirror_sync.log

# --- token (hanya di memori) ---
GH3=$(awk 'NR==20{print; exit}' "$CRED" | tr -d '\r\n ')   # mulkymalikuldhaher (push OK)
GH4=$(awk 'NR==26{print; exit}' "$CRED" | tr -d '\r\n ')   # org dhaher-labs
CB=$(awk  'NR==42{print; exit}' "$CRED" | tr -d '\r\n ')   # codeberg (user + org)
GL=$(awk  'NR==32{print; exit}' "$CRED" | tr -d '\r\n ')   # gitlab glpat

U_GH1="https://x-access-token:${GH3}@github.com/mulkymalikuldhaher/DhaherOS.git"
U_ORG="https://x-access-token:${GH4}@github.com/dhaher-labs/DhaherOS.git"
U_CB="https://mulkymalikuldhr:${CB}@codeberg.org/mulkymalikuldhr/dhaheros.git"
U_CB_ORG="https://mulkymalikuldhr:${CB}@codeberg.org/Dhaher-Labs/dhaheros.git"
U_GL="https://oauth2:${GL}@gitlab.com/mulkymalikuldhr/dhaheros.git"

CLEAN_GH1="https://github.com/mulkymalikuldhaher/DhaherOS.git"
CLEAN_ORG="https://github.com/dhaher-labs/DhaherOS.git"
CLEAN_CB="https://codeberg.org/mulkymalikuldhr/dhaheros.git"
CLEAN_CB_ORG="https://codeberg.org/Dhaher-Labs/dhaheros.git"
CLEAN_GL="https://gitlab.com/mulkymalikuldhr/dhaheros.git"

beat() { echo "[$(TZ='Asia/Jakarta' date +'%F %T %z')] push_dhaheros: $*" >> "$LOG"; }
out()  { echo "$*"; }

local_main=$(git -C "$REPO" rev-parse main 2>/dev/null || echo "")

sanitize() { # sanitize push stderr dari token
  printf '%s' "$1" | sed -e "s/${GH3}/[TOKEN]/g" -e "s/${GH4}/[TOKEN]/g" \
    -e "s/${CB}/[TOKEN]/g" -e "s/${GL}/[TOKEN]/g" \
    -e 's#https://[^@ ]*@#https://[REDACTED]@#g'
}

remote_state() { # $1=url ; set R_MAIN
  local r
  r=$(git ls-remote "$1" refs/heads/main 2>/dev/null)
  R_MAIN=$(printf '%s\n' "$r" | awk '$2=="refs/heads/main"{print $1}')
}

cmd_check() {
  out "== CHECK 5 remotes DhaherOS $(TZ='Asia/Jakarta' date +'%F %T') =="
  out "lokal (my-project=bh.git mirror): main=${local_main:0:12}"
  local fail=0
  for spec in "$U_GH1|gh:mulkymalikuldhaher" "$U_ORG|gh:dhaher-labs(org)" \
              "$U_CB|codeberg:mulkymalikuldhr" "$U_CB_ORG|codeberg:Dhaher-Labs(org)" \
              "$U_GL|gitlab:mulkymalikuldhr"; do
    url="${spec%%|*}"; label="${spec##*|}"
    R_MAIN=""
    remote_state "$url"
    if [ -z "$R_MAIN" ] && git ls-remote "$url" >/dev/null 2>&1; then
      out "$label  EMPTY (repo ada, belum ada main)"
    elif [ -z "$R_MAIN" ]; then
      out "$label  TIDAK TERJANGKAU (auth/jaringan/repo-hilang)"; fail=$((fail+1))
    elif [ "$R_MAIN" = "$local_main" ]; then
      out "$label  OK sinkron (${R_MAIN:0:12})"
    elif git -C "$REPO" merge-base --is-ancestor "$R_MAIN" "$local_main" 2>/dev/null; then
      out "$label  BEHIND (remote ${R_MAIN:0:12} < lokal ${local_main:0:12}) -> perlu push"
    else
      out "$label  DIVERGEN (remote ${R_MAIN:0:12} bukan ancestor lokal) -> NO FORCE"; fail=$((fail+1))
    fi
  done
  return "$fail"
}

push_one() { # $1=url $2=label
  local url="$1" label="$2" rc=0 pout
  remote_state "$url"
  if [ -n "$R_MAIN" ] && [ "$R_MAIN" = "$local_main" ]; then
    out "[$label] sudah sinkron (${R_MAIN:0:12})"; return 0
  fi
  if [ -n "$R_MAIN" ] && ! git -C "$REPO" merge-base --is-ancestor "$R_MAIN" "$local_main" 2>/dev/null; then
    out "[$label] DIVERGEN (remote ${R_MAIN:0:12} vs lokal ${local_main:0:12}) — TIDAK di-force, perlu tinjauan pemilik"
    beat "ALERT $label divergen remote=${R_MAIN:0:12} lokal=${local_main:0:12}"
    return 2
  fi
  for i in 1 2 3; do
    pout=$(git -C "$REPO" push "$url" main 2>&1); rc=$?
    [ $rc -eq 0 ] && break
    sleep 8
  done
  if [ $rc -eq 0 ]; then
    remote_state "$url"
    if [ "$R_MAIN" = "$local_main" ]; then
      out "[$label] PUSH OK + verify (main ${R_MAIN:0:12})"
      beat "PUSH OK $label main=${R_MAIN:0:12}"
      return 0
    fi
    out "[$label] push terkirim tapi VERIFY GAGAL (remote ${R_MAIN:-none})"
    beat "ALERT $label verify pasca-push gagal"
    return 1
  fi
  out "[$label] PUSH FAIL 3x: $(sanitize "$pout" | head -1)"
  beat "ALERT $label push gagal 3x"
  return 1
}

cmd_push() {
  out "== PUSH DhaherOS -> 5 remotes $(TZ='Asia/Jakarta' date +'%F %T') =="
  out "lokal main=${local_main:0:12}"
  local fail=0
  push_one "$U_GH1"    "gh:mulkymalikuldhaher"     || fail=$((fail+1))
  push_one "$U_ORG"    "gh:dhaher-labs(org)"       || fail=$((fail+1))
  push_one "$U_CB"     "codeberg:mulkymalikuldhr"  || fail=$((fail+1))
  push_one "$U_CB_ORG" "codeberg:Dhaher-Labs(org)" || fail=$((fail+1))
  push_one "$U_GL"     "gitlab:mulkymalikuldhr"    || fail=$((fail+1))
  # remotes bernama (URL bersih, tanpa token) di repo lokal utk wiring
  ensure_remote dhaheros-gh-uldaher "$CLEAN_GH1"
  ensure_remote dhaheros-gh-org     "$CLEAN_ORG"
  ensure_remote dhaheros-codeberg   "$CLEAN_CB"
  ensure_remote dhaheros-codeberg-org "$CLEAN_CB_ORG"
  ensure_remote dhaheros-gitlab     "$CLEAN_GL"
  return "$fail"
}

ensure_remote() { # $1=nama $2=url-bersih (tanpa token)
  if git -C "$REPO" remote get-url "$1" >/dev/null 2>&1; then
    git -C "$REPO" remote set-url "$1" "$2"
  else
    git -C "$REPO" remote add "$1" "$2"
  fi
}

case "${1:-all}" in
  check) cmd_check ;;
  push)  cmd_push ;;
  all)   cmd_check; cmd_push; beat "=== push_dhaheros selesai ===" ;;
  *) echo "pemakaian: $0 {check|push|all}"; exit 1 ;;
esac
