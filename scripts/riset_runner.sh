#!/usr/bin/env bash
# Runner riset aset: SEQUENTIAL + jeda panjang (anti 429). Berputar maks 3 ronde.
# Skip target yang sudah sukses. Output: /tmp/riset/<type>-<id>.json
set -u
OUT=/tmp/riset
LIST=/home/z/my-project/scripts/riset_targets.txt
mkdir -p "$OUT"
ok_count() { ls "$OUT"/*.json 2>/dev/null | wc -l; }
for round in 1 2 3; do
  echo "=== ROUND $round start $(date +%H:%M:%S) ok=$(ok_count) ==="
  while IFS='|' read -r type id query; do
    [ -z "$type" ] && continue
    f="$OUT/$type-$id.json"
    if [ -s "$f" ] && python3 -c "import json,sys;d=json.load(open('$f'));sys.exit(0 if d.get('success') and d.get('count',0)>0 else 1)" 2>/dev/null; then
      continue
    fi
    sleep 150
    z-ai image-search -q "$query" --count 6 --gl us --no-rank --output "$f" >/dev/null 2>"$OUT/$type-$id.err"
    rc=$?
    if [ $rc -eq 0 ] && [ -s "$f" ]; then
      st=$(python3 -c "import json;d=json.load(open('$f'));print(d.get('success'),d.get('count',0))" 2>/dev/null || echo "?")
      echo "[$round] OK  $type-$id -> $st"
    else
      echo "[$round] ERR $type-$id rc=$rc $(head -c 80 "$OUT/$type-$id.err" | tr '\n' ' ')"
      rm -f "$f"
    fi
  done < "$LIST"
  total=$(grep -c -v '^\s*$' "$LIST")
  echo "=== ROUND $round end ok=$(ok_count)/$total ==="
  [ "$(ok_count)" -ge "$total" ] && break
  sleep 120
done
echo "RUNNER DONE $(date +%H:%M:%S) ok=$(ok_count)"
