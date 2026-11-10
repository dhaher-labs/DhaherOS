#!/usr/bin/env bash
# Riset aset kampus — 1 query per target, 4 paralel, output JSON ke /tmp/riset/
# Tidak menyentuh kode. Hanya z-ai image-search (read-only eksternal).
set -u
OUT=/tmp/riset
LIST=/home/z/my-project/scripts/riset_targets.txt
mkdir -p "$OUT"
worker() {
  local line="$1"
  local type id query
  IFS='|' read -r type id query <<< "$line"
  if [ -s "$OUT/$type-$id.json" ]; then echo "SKIP $type-$id (ada)"; return; fi
  echo "RUN  $type-$id :: $query"
  z-ai image-search -q "$query" --count 6 --gl us --no-rank --output "$OUT/$type-$id.json" >/dev/null 2>"$OUT/$type-$id.err"
  local code=$?
  echo "DONE $type-$id rc=$code"
}
export -f worker
export OUT
# 4 jalur paralel
grep -v '^\s*$' "$LIST" | xargs -d '\n' -P 4 -I{} bash -c 'worker "$@"' _ {}
echo "ALL SEARCHES DONE $(date +%H:%M:%S)"
