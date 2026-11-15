#!/usr/bin/env bash
# ops/pre_commit.sh — R56 CI gate for DhaherOS:
# (1) bun build --target=bun semua entry (0 error)  (2) TODO/FIXME baru vs baseline HEAD (list saja)
# (3) pola token regex di staged files (deny; konten match TIDAK dicetak)
set -euo pipefail
cd "$(dirname "$0")/.."
TMPD="$(mktemp -d)"
trap 'rm -rf "$TMPD"' EXIT
fail=0

echo "== [1/3] bun build --target=bun (index gateway worker executor flow) =="
for e in index gateway worker executor flow; do
  if bun build --target=bun --outdir "$TMPD/$e" "src/$e.ts" >/dev/null 2>"$TMPD/$e.err"; then
    echo "  ok    src/$e.ts"
  else
    echo "  FAIL  src/$e.ts"
    tail -n 5 "$TMPD/$e.err" || true
    fail=1
  fi
done
[ "$fail" -eq 0 ] || { echo "RESULT: BUILD FAIL"; exit 1; }

echo "== [2/3] TODO/FIXME baru vs baseline (HEAD) — list saja =="
diff_todo="$(git diff HEAD -- src/ | grep -E '^\+.*(TODO|FIXME)' | grep -vE '^\+\+\+' || true)"
untracked_todo="$(git ls-files --others --exclude-standard -- src/ | xargs -r grep -HnE 'TODO|FIXME' 2>/dev/null || true)"
drift="${diff_todo}${untracked_todo}"
if [ -n "$drift" ]; then
  printf '%s\n' "$drift" | sed 's/^/  TODO-DRIFT /' | head -n 20
else
  echo "  (none — tidak ada TODO/FIXME baru vs baseline)"
fi

echo "== [3/3] token scan pada staged files (deny, match disembunyikan) =="
pats=(
  'AKIA[0-9A-Z]{16}'
  'gh[pousr]_[A-Za-z0-9]{36}'
  'sk-[A-Za-z0-9_-]{20,}'
  'xox[baprs]-[A-Za-z0-9-]{10,}'
  '-----BEGIN [A-Z ]*PRIVATE KEY-----'
  'Bearer [A-Za-z0-9._-]{20,}'
  '(api[_-]?key|secret|token|passwd|password|bearer)[[:space:]]*[:=][[:space:]]*"[^"[:space:]]{8,}'
)
staged="$(git diff --cached --name-only || true)"
hit=0
if [ -z "$staged" ]; then
  echo "  (skip — tidak ada file staged)"
else
  while IFS= read -r f; do
    [ -f "$f" ] || continue
    for p in "${pats[@]}"; do
      n="$(grep -icEI -- "$p" "$f" || true)"
      if [ "${n:-0}" -gt 0 ]; then
        echo "  DENY  $f (pola cocok x${n}, konten disembunyikan)"
        hit=1
      fi
    done
  done < <(printf '%s\n' "$staged")
fi
[ "$hit" -eq 0 ] || { echo "RESULT: TOKEN SCAN DENY"; exit 1; }
echo "RESULT: PASS — build 0 error, TODO drift ter-list, tidak ada token di staged files"
