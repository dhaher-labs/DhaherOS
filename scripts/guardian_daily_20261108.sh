#!/usr/bin/env bash
# guardian-daily 2026-11-08 (Job 486084) — read-only repo/remote integrity check.
# Lokal /home/z/blackhornet MISSING dari disk -> TANPA EXPECT, TANPA push (guardian read-only).
# Token: tidak pernah di-echo; error output disanitasi.
set -u
CREDS=/home/z/my-project/credentials/creds.txt
g() { awk -v n="$1" 'NR==n{print; exit}' "$CREDS" | tr -d '\r\n '; }
GH2=$(g 14); GH3=$(g 20); GH4=$(g 26); GL=$(g 32); CB=$(g 42)

probe() {
  local label="$1"; shift
  local url="$1"; shift
  local out rc i
  rc=99
  for i in 1 2 3; do
    out=$(timeout 45 git ls-remote "$url" "$@" 2>&1); rc=$?
    [ $rc -eq 0 ] && break
    sleep 8
  done
  echo "--- $label rc=$rc"
  if [ $rc -eq 0 ]; then
    printf '%s\n' "$out" | awk '{ref=$2; sha=substr($1,1,12); sub("^refs/heads/","",ref); sub("^refs/tags/","",ref); printf "  %s=%s\n", ref, sha}'
  else
    printf '%s\n' "$out" | sed -e 's#https://[^@ ]*@#https://[REDACTED]@#g' | head -2 | sed 's/^/  ERR: /'
  fi
}

echo "== A. BLACKHORNET (lokal MISSING -> hanya probe remote, TANPA push) =="
probe "BH-gh-mulkymalikuldhaher" "https://x-access-token:$GH3@github.com/mulkymalikuldhaher/blackhornet.git" refs/heads/main refs/tags/v7.0.0 'refs/tags/v7.0.0^{}'
probe "BH-gh-mulkymalikuldhrs" "https://x-access-token:$GH2@github.com/mulkymalikuldhrs/blackhornet.git" refs/heads/main refs/tags/v7.0.0 'refs/tags/v7.0.0^{}'
probe "BH-gh-dhaher-labs" "https://x-access-token:$GH4@github.com/dhaher-labs/blackhornet.git" refs/heads/main refs/tags/v7.0.0 'refs/tags/v7.0.0^{}'
probe "BH-cb-mulkymalikuldhr" "https://mulkymalikuldhr:$CB@codeberg.org/mulkymalikuldhr/blackhornet.git" refs/heads/main refs/tags/v7.0.0 'refs/tags/v7.0.0^{}'
probe "BH-cb-DhaherLabs" "https://mulkymalikuldhr:$CB@codeberg.org/Dhaher-Labs/blackhornet.git" refs/heads/main refs/tags/v7.0.0 'refs/tags/v7.0.0^{}'
probe "BH-gl-mulkymalikuldhr" "https://oauth2:$GL@gitlab.com/mulkymalikuldhr/blackhornet.git" refs/heads/main refs/tags/v7.0.0 'refs/tags/v7.0.0^{}'

echo "== B. KUTA-ECOSYSTEM (baseline main=740681c7.., v20.0.0=ea11e08d.., v20.0.1-final=001bc7a5..) =="
KUTA_REFS=(refs/heads/main refs/tags/v20.0.0 'refs/tags/v20.0.0^{}' refs/tags/v20.0.1-final 'refs/tags/v20.0.1-final^{}')
probe "KUTA-gh-mulkymalikuldhrs" "https://x-access-token:$GH2@github.com/mulkymalikuldhrs/kuta-ecosystem.git" "${KUTA_REFS[@]}"
probe "KUTA-cb-DhaherLabs" "https://mulkymalikuldhr:$CB@codeberg.org/Dhaher-Labs/kuta-ecosystem.git" "${KUTA_REFS[@]}"
probe "KUTA-gl-mulkymalikuldhr" "https://oauth2:$GL@gitlab.com/mulkymalikuldhr/kuta-ecosystem.git" "${KUTA_REFS[@]}"
probe "KUTA-gh-mulkymalikuldhaher-OPSIONAL" "https://x-access-token:$GH3@github.com/mulkymalikuldhaher/kuta-ecosystem.git" "${KUTA_REFS[@]}"
probe "KUTA-gh-dhaher-labs-OPSIONAL" "https://x-access-token:$GH4@github.com/dhaher-labs/kuta-ecosystem.git" "${KUTA_REFS[@]}"
echo "== SELESAI =="
