#!/usr/bin/env bash
# discover_remotes.sh — identifikasi identitas tiap token & keberadaan repo blackhornet
# KEAMANAN: token TIDAK PERNAH di-print; hanya login/HTTP code/skope non-rahasia.
set -u
CRED="/home/z/my-project/credentials/repo credential.txt"

# Ekstraksi token berurutan (urutan kemunculan di file)
mapfile -t GHT < <(grep -o 'github_pat_[A-Za-z0-9_]*' "$CRED")
T_GH1="${GHT[0]:-}"    # "org dhaher-labs ... 366 days" (baris pertama)
T_GH2="${GHT[1]:-}"    # mulkymalikuldhrs
T_GH3="${GHT[2]:-}"    # mulkymalikuldhaher
T_GH4="${GHT[3]:-}"    # org dhaher-labs
T_GL=$(grep -o 'glpat-[A-Za-z0-9._]*' "$CRED" | head -1)
T_CB=$(awk '/^Codeberg token/{getline; gsub(/^[ \t]+|[ \t]+$/,""); print}' "$CRED")

gh_id() { # $1=token $2=label
  local r login
  r=$(curl -s --max-time 15 -H "Authorization: Bearer $1" https://api.github.com/user)
  login=$(printf '%s' "$r" | python3 -c "import json,sys;d=json.load(sys.stdin);print(d.get('login',''))" 2>/dev/null)
  echo "[$2] login=$login"
  printf '%s' "$r" | python3 -c "
import json,sys
d=json.load(sys.stdin)
print('  scopes-finegrained:', 'repo(s)' if d.get('login') else 'N/A/GAGAL')
" 2>/dev/null
  if [ -n "$login" ]; then
    echo "  orgs: $(curl -s --max-time 15 -H "Authorization: Bearer $1" https://api.github.com/user/orgs | python3 -c "import json,sys;print(','.join(o['login'] for o in json.load(sys.stdin)))" 2>/dev/null)"
    echo "  repo blackhornet milik $login: HTTP $(curl -s -o /dev/null -w '%{http_code}' --max-time 15 -H "Authorization: Bearer $1" "https://api.github.com/repos/$login/blackhornet")"
  fi
}

echo "=== GITHUB ==="
[ -n "$T_GH1" ] && gh_id "$T_GH1" "GH-token-1 (366d)"
[ -n "$T_GH2" ] && gh_id "$T_GH2" "GH-token-2"
[ -n "$T_GH3" ] && gh_id "$T_GH3" "GH-token-3"
[ -n "$T_GH4" ] && gh_id "$T_GH4" "GH-token-4"
# Org check via token org
if [ -n "$T_GH4" ]; then
  echo "org dhaher-labs repo blackhornet: HTTP $(curl -s -o /dev/null -w '%{http_code}' --max-time 15 -H "Authorization: Bearer $T_GH4" "https://api.github.com/repos/dhaher-labs/blackhornet")"
fi

echo "=== CODEBERG ==="
if [ -n "$T_CB" ]; then
  r=$(curl -s --max-time 15 -H "Authorization: token $T_CB" https://codeberg.org/api/v1/user)
  CB_LOGIN=$(printf '%s' "$r" | python3 -c "import json,sys;print(json.load(sys.stdin).get('login',''))" 2>/dev/null)
  echo "codeberg login=$CB_LOGIN"
  if [ -n "$CB_LOGIN" ]; then
    echo "repo blackhornet: HTTP $(curl -s -o /dev/null -w '%{http_code}' --max-time 15 -H "Authorization: token $T_CB" "https://codeberg.org/api/v1/repos/$CB_LOGIN/blackhornet")"
  fi
else
  echo "token codeberg tidak terbaca"
fi

echo "=== GITLAB (status repo lama; ship ditangani Job 476769) ==="
if [ -n "$T_GL" ]; then
  echo "old repo 84098045: HTTP $(curl -s -o /dev/null -w '%{http_code}' --max-time 15 -H "PRIVATE-TOKEN: $T_GL" "https://gitlab.com/api/v4/projects/84098045?simple=true")"
  echo "user login: $(curl -s --max-time 15 -H "PRIVATE-TOKEN: $T_GL" "https://gitlab.com/api/v4/user" | python3 -c "import json,sys;print(json.load(sys.stdin).get('username',''))" 2>/dev/null)"
fi
