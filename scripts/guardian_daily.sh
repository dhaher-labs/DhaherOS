#!/usr/bin/env bash
# guardian_daily.sh - Job 486084 (Task ID: 22 guardian-daily)
# Read-only integrity guardian except fast-forward catch-up push (blackhornet main+v7.0.0 only).
set -u
CF=/home/z/my-project/credentials/creds.txt
tok() { awk -v n="$1" 'NR==n{print; exit}' "$CF" | tr -d '\r\n '; }
GH2=$(tok 14); GH3=$(tok 20); GH4=$(tok 26); GL=$(tok 32); CB=$(tok 42)
san() { sed -e 's/https:\/\/[^@ ]*@/https:\/\/[REDACTED]@/g'; }
BH=/home/z/blackhornet
EXP_MAIN=""; EXP_TAG=""; BH_NOTE=""
EXPECT_TAG_PREFIX="93f745edd2d9"

echo "== (A) BLACKHORNET local =="
if [ -d "$BH/.git" ]; then
  EXP_MAIN=$(git -C "$BH" rev-parse main 2>/dev/null)
  EXP_TAG=$(git -C "$BH" rev-parse 'v7.0.0^{commit}' 2>/dev/null)
  ST=$(git -C "$BH" status --porcelain 2>/dev/null)
  if [ -z "$ST" ]; then echo "BH local: clean main=$EXP_MAIN tag=$EXP_TAG"; else echo "BH local DIRTY:"; echo "$ST" | san | head -5; fi
else
  echo "BH local MISSING -> restore-clone per ecosystem protocol"
  CLONED_FROM=""
  for src in "gh2|https://x-access-token:$GH2@github.com/mulkymalikuldhrs/blackhornet.git" \
             "gh3|https://x-access-token:$GH3@github.com/mulkymalikuldhaher/blackhornet.git" \
             "gh4|https://x-access-token:$GH4@github.com/dhaher-labs/blackhornet.git" \
             "cb1|https://mulkymalikuldhr:$CB@codeberg.org/mulkymalikuldhr/blackhornet.git"; do
    lbl="${src%%|*}"; url="${src#*|}"
    if timeout 90 git clone -q "$url" "$BH" 2>/tmp/gd_clone_err; then
      CLONED_FROM="$lbl"; break
    else
      echo "clone via $lbl failed: $(san </tmp/gd_clone_err | tail -1)"
    fi
  done
  if [ -n "$CLONED_FROM" ]; then
    git -C "$BH" remote remove origin 2>/dev/null
    EXP_MAIN=$(git -C "$BH" rev-parse main 2>/dev/null)
    EXP_TAG=$(git -C "$BH" rev-parse 'v7.0.0^{commit}' 2>/dev/null)
    BH_NOTE="local-restored-from:$CLONED_FROM"
    echo "BH local RESTORED from $CLONED_FROM main=$EXP_MAIN tag=$EXP_TAG"
  else
    echo "BH local RESTORE FAILED (all sources)"
  fi
fi
if [ -n "$EXP_TAG" ]; then
  case "$EXP_TAG" in "$EXPECT_TAG_PREFIX"*) echo "tag v7.0.0 commit matches expected prefix $EXPECT_TAG_PREFIX";; *) echo "WARN tag v7.0.0 commit $EXP_TAG != expected prefix $EXPECT_TAG_PREFIX (report only, no tag change)";; esac
fi

# ls-remote with anti-abuse retries (initial + 3 retries, sleep 8); prints raw refs output
lsr() { local url="$1" out rc try
  for try in 1 2 3 4; do
    out=$(timeout 45 git ls-remote "$url" 2>&1 | san); rc=$?
    if [ $rc -eq 0 ]; then printf '%s' "$out"; return 0; fi
    [ $try -lt 4 ] && sleep 8
  done
  echo "LSR-FAIL rc=$rc $(echo "$out" | tail -1)"; return 99
}
parse() { # sets globals R_MAIN R_TAG R_PEELED from full ls-remote output + ref names
  local mref="$2" tref="$3"
  R_MAIN=$(printf '%s' "$1" | awk -v r="$mref" '$2==r{print $1; exit}')
  R_TAG=$(printf '%s' "$1" | awk -v r="$tref" '$2==r{print $1; exit}')
  R_PEELED=$(printf '%s' "$1" | awk -v r="$tref^{}" '$2==r{print $1; exit}')
  [ -z "$R_PEELED" ] && R_PEELED="$R_TAG"
}

# classify + optional safe catch-up push; args: label url
check_bh() {
  local label="$1" url="$2" out rc
  out=$(lsr "$url"); rc=$?
  if [ $rc -ne 0 ]; then
    case "$label" in
      gh-mulkymalikuldhrs) echo "BH $label: KNOWN-UNREACHABLE (akun suspended, menunggu appeal user)"; echo "KNOWN";;
      *) echo "BH $label: GAGAL-CHECK ($(echo "$out" | tail -1))"; echo "FAIL";;
    esac; return
  fi
  parse "$out" refs/heads/main refs/tags/v7.0.0
  local mm=0 tm=0
  [ -n "$R_MAIN" ] && [ "$R_MAIN" = "$EXP_MAIN" ] && mm=1
  [ -n "$R_PEELED" ] && [ "$R_PEELED" = "$EXP_TAG" ] && tm=1
  if [ $mm -eq 1 ] && [ $tm -eq 1 ]; then echo "BH $label: OK (main+tag match)"; echo "OK"; return; fi
  # determine direction (only if objects known locally)
  local behind=0 ahead=0 known=1
  if [ -n "$R_MAIN" ]; then
    if git -C "$BH" cat-file -e "$R_MAIN^{commit}" 2>/dev/null; then
      git -C "$BH" merge-base --is-ancestor "$R_MAIN" "$EXP_MAIN" 2>/dev/null && [ "$R_MAIN" != "$EXP_MAIN" ] && behind=1
      git -C "$BH" merge-base --is-ancestor "$EXP_MAIN" "$R_MAIN" 2>/dev/null && [ "$R_MAIN" != "$EXP_MAIN" ] && ahead=1
    else known=0; fi
  fi
  if [ $mm -eq 1 ] && [ $tm -eq 0 ]; then behind=1; fi   # tag missing/old but main ok -> catch-up
  if [ $behind -eq 1 ]; then
    echo "BH $label: BEHIND (main=$R_MAIN tag_peeled=$R_PEELED) -> safe catch-up push main v7.0.0"
    local pout prc try
    for try in 1 2 3 4; do
      pout=$(git -C "$BH" push "$url" main v7.0.0 2>&1 | san); prc=$?
      [ $prc -eq 0 ] && break
      [ $try -lt 4 ] && sleep 12
    done
    if [ $prc -eq 0 ]; then
      local vout vmain vtag
      vout=$(lsr "$url"); parse "$vout" refs/heads/main refs/tags/v7.0.0; vmain="$R_MAIN"; vtag="$R_PEELED"
      if [ "$vmain" = "$EXP_MAIN" ] && [ "$vtag" = "$EXP_TAG" ]; then echo "BH $label: FIXED+VERIFIED"; echo "FIXED"; else echo "BH $label: PUSHED but verify mismatch (main=$vmain tag=$vtag)"; echo "FAIL"; fi
    else
      echo "BH $label: GAGAL-FIX after retries: $(echo "$pout" | tail -1)"; echo "FAIL"
    fi
  elif [ $ahead -eq 1 ]; then
    echo "BH $label: DRIFT-REVERSE (remote main ahead of local) - no action"; echo "DRIFT"
  elif [ $known -eq 0 ]; then
    echo "BH $label: DRIFT (remote main=$R_MAIN unknown locally, cannot prove ancestor) - no action"; echo "DRIFT"
  else
    echo "BH $label: DRIFT (main=$R_MAIN vs local=$EXP_MAIN; tag=$R_PEELED vs $EXP_TAG) - no action"; echo "DRIFT"
  fi
}

echo "== (A) BLACKHORNET remotes =="
R1=$(check_bh gh-mulkymalikuldhrs "https://x-access-token:$GH2@github.com/mulkymalikuldhrs/blackhornet.git" | tail -1) || true
RES_GH2=${R1}
RES_GH3=$(check_bh gh-mulkymalikuldhaher "https://x-access-token:$GH3@github.com/mulkymalikuldhaher/blackhornet.git" | tail -1)
RES_GH4=$(check_bh gh-dhaher-labs "https://x-access-token:$GH4@github.com/dhaher-labs/blackhornet.git" | tail -1)
RES_CB1=$(check_bh cb-mulkymalikuldhr "https://mulkymalikuldhr:$CB@codeberg.org/mulkymalikuldhr/blackhornet.git" | tail -1)
RES_CB2=$(check_bh cb-Dhaher-Labs "https://mulkymalikuldhr:$CB@codeberg.org/Dhaher-Labs/blackhornet.git" | tail -1)
# GL: report only, NEVER push (ship is Job 476769 authority)
glout=$(lsr "https://oauth2:$GL@gitlab.com/mulkymalikuldhr/blackhornet.git"); glrc=$?
if [ $glrc -ne 0 ]; then RES_GL="KNOWN-PRE-SHIP (404/anti-abuse normal, repo lama menunggu deletion; ship=Job 476769)"; echo "BH gitlab: $RES_GL"
else parse "$glout" refs/heads/main refs/tags/v7.0.0; RES_GL="GL-REACHABLE main=$R_MAIN tag=$R_PEELED (lapor saja, ship=Job 476769)"; echo "BH gitlab: $RES_GL"; fi

echo "== (B) KUTA-ECOSYSTEM cross-remote =="
KM=740681c7f46b6f8ce4de2a4dc6404d55e07af4dd; KT1=ea11e08dded4344e2f42381e80d098f7eb5ab3c8; KT2=001bc7a5f8ee0c65860a3c961191784a3f918f6a
check_kuta() { local label="$1" url="$2" out rc
  out=$(lsr "$url"); rc=$?
  if [ $rc -ne 0 ]; then echo "KUTA $label: GAGAL-CHECK ($(echo "$out" | tail -1))"; echo "FAIL"; return; fi
  parse "$out" refs/heads/main refs/tags/v20.0.0
  local t1="$R_PEELED"
  R_PEELED=""
  parse "$out" refs/heads/main refs/tags/v20.0.1-final
  local t2="$R_PEELED" m="$R_MAIN"
  local s="main=$m v20.0.0=$t1 v20.0.1-final=$t2"
  if [ "$m" = "$KM" ] && [ "$t1" = "$KT1" ] && [ "$t2" = "$KT2" ]; then echo "KUTA $label: OK ($s)"; echo "OK"; else echo "KUTA $label: DRIFT ($s) - lapor saja, tanpa auto-fix"; echo "DRIFT"; fi
}
RES_KGH2=$(check_kuta gh-mulkymalikuldhrs "https://x-access-token:$GH2@github.com/mulkymalikuldhrs/kuta-ecosystem.git" | tail -1)
RES_KCB=$(check_kuta cb-Dhaher-Labs "https://mulkymalikuldhr:$CB@codeberg.org/Dhaher-Labs/kuta-ecosystem.git" | tail -1)
RES_KGL=$(check_kuta gitlab-mulkymalikuldhr "https://oauth2:$GL@gitlab.com/mulkymalikuldhr/kuta-ecosystem.git" | tail -1)
# extra probes (may fail, report only)
kgh3out=$(timeout 45 git ls-remote "https://x-access-token:$GH3@github.com/mulkymalikuldhaher/kuta-ecosystem.git" 2>&1 | san); kgh3rc=$?
[ $kgh3rc -eq 0 ] && RES_KGH3="PROBE-OK main=$(printf '%s' "$kgh3out" | awk '$2=="refs/heads/main"{print $1}')" || RES_KGH3="PROBE-GAGAL (diperbolehkan gagal)"
kgh4out=$(timeout 45 git ls-remote "https://x-access-token:$GH4@github.com/dhaher-labs/kuta-ecosystem.git" 2>&1 | san); kgh4rc=$?
[ $kgh4rc -eq 0 ] && RES_KGH4="PROBE-OK main=$(printf '%s' "$kgh4out" | awk '$2=="refs/heads/main"{print $1}')" || RES_KGH4="PROBE-GAGAL (diperbolehkan gagal)"
echo "KUTA probe gh3: $RES_KGH3"; echo "KUTA probe gh4: $RES_KGH4"

echo "== (F) summary =="
TOTAL_OK=0; TOTAL_DRIFT=0; TOTAL_FAIL=0
for r in "$RES_GH2" "$RES_GH3" "$RES_GH4" "$RES_CB1" "$RES_CB2" "$RES_GL" "$RES_KGH2" "$RES_KCB" "$RES_KGL"; do
  case "$r" in OK|FIXED|KNOWN*) [ "$r" = "OK" -o "$r" = "FIXED" ] && TOTAL_OK=$((TOTAL_OK+1));;
    DRIFT*) TOTAL_DRIFT=$((TOTAL_DRIFT+1));;
    FAIL*) TOTAL_FAIL=$((TOTAL_FAIL+1));;
  esac
done
echo "TOTALS: OK/FIXED=$TOTAL_OK DRIFT=$TOTAL_DRIFT FAIL=$TOTAL_FAIL"

WLINE="| $(date -u '+%F %T') UTC | Task ID: 22 guardian-daily | BH[${BH_NOTE:-local-present}] gh2=$RES_GH2 gh3=$RES_GH3 gh4=$RES_GH4 cb1=$RES_CB1 cb2=$RES_CB2 gl=$RES_GL; KUTA gh2=$RES_KGH2 cb=$RES_KCB gl=$RES_KGL probe_gh3=$RES_KGH3 probe_gh4=$RES_KGH4 | done | ec |"
printf '%s\n' "$WLINE" >> /home/z/my-project/worklog.md
echo "WORKLOG APPENDED"
