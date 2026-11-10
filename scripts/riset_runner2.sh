#!/usr/bin/env bash
# Runner v2: SEQUENTIAL + jeda 150s, CAPTION ON (tanpa --no-rank) agar hasil bisa
# difilter konten via caption. Berputar maks 4 ronde. Skip target yang sudah sukses.
set -u
OUT=/tmp/riset
LIST=/home/z/my-project/scripts/riset_targets2.txt
mkdir -p "$OUT"
ok_count() { ls "$OUT"/logo-*.json "$OUT"/photo-*.json 2>/dev/null | grep -v -E "logo-(ima|itbu|stai-al-hidayah-tasikmalaya|stba-lia-yogyakarta|stie-gici-depok|stie-widya-darma|stt-bt|unlip-sukabumi|unas|universitas-teknologi-bandung|uui|universitas-yuppentek-indonesia)\.json" | grep -v -E "photo-(ima|itbu|stai|stba|stie-gici|stie-widya|stt-bt|uicm|unsub|uui)\.json" | wc -l; }
total=$(grep -c -v '^\s*$' "$LIST")
for round in 1 2 3 4; do
  echo "=== ROUND $round start $(date +%H:%M:%S) ==="
  while IFS='|' read -r type id query; do
    [ -z "$type" ] && continue
    f="$OUT/$type-$id.json"
    if [ -s "$f" ] && python3 -c "import json,sys;d=json.load(open('$f'));sys.exit(0 if d.get('success') and d.get('count',0)>0 else 1)" 2>/dev/null; then
      continue
    fi
    sleep 150
    z-ai image-search -q "$query" --count 6 --gl us --output "$f" >/dev/null 2>"$OUT/$type-$id.err"
    rc=$?
    if [ $rc -eq 0 ] && [ -s "$f" ]; then
      st=$(python3 -c "import json;d=json.load(open('$f'));print(d.get('success'),d.get('count',0))" 2>/dev/null || echo "?")
      echo "[$round] OK  $type-$id -> $st"
    else
      echo "[$round] ERR $type-$id rc=$rc"
      rm -f "$f"
    fi
  done < "$LIST"
  echo "=== ROUND $round end $(date +%H:%M:%S) ==="
  sleep 120
done
echo "RUNNER V2 DONE $(date +%H:%M:%S)"
