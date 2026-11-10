#!/usr/bin/env bash
# Harvest hasil riset: dari /tmp/riset/<type>-<id>.json (sukses) -> download kandidat
# terbaik ke my-project/public/assets/{logos,campus}/<id>.<ext> + catat harvest.tsv
set -u
OUT=/tmp/riset
DEST=/home/z/my-project/public/assets
TSV="$OUT/harvest.tsv"
[ -f "$TSV" ] || printf "id\ttype\tfile\tsourceUrl\tsourceSite\tw\th\n" > "$TSV"

pick_json() { python3 - "$1" "$2" <<'PY'
import json, sys, re
path, kind = sys.argv[1], sys.argv[2]
try:
    d = json.load(open(path))
except Exception:
    sys.exit(0)
if not d.get("success"): sys.exit(0)
rows = d.get("results") or []
def w(r):
    m = re.search(r"\d+", str(r.get("original_width") or "0"))
    return int(m.group()) if m else 0
def h(r):
    m = re.search(r"\d+", str(r.get("original_height") or "0"))
    return int(m.group()) if m else 0
minw = 300 if kind == "logo" else 500
pool = sorted(rows, key=w, reverse=True)
# pilih terbesar yang memenuhi minimum; kalau tak ada, ambil terbesar apa adanya
for r in pool:
    if w(r) >= minw:
        print(json.dumps({"url": r["original_url"], "source": r.get("source",""), "w": w(r), "h": h(r)}))
        sys.exit(0)
if pool:
    print(json.dumps({"url": pool[0]["original_url"], "source": pool[0].get("source",""), "w": w(pool[0]), "h": h(pool[0])}))
PY
}

for f in "$OUT"/logo-*.json "$OUT"/photo-*.json; do
  [ -f "$f" ] || continue
  base=$(basename "$f" .json)
  type=${base%%-*}; id=${base#*-}
  file_col=$(awk -F'\t' -v i="$id" -v t="$type" '$1==i && $2==t {print $3; exit}' "$TSV")
  [ -n "$file_col" ] && continue  # sudah di-harvest
  pick=$(pick_json "$f" "$type")
  [ -z "$pick" ] && { echo "SKIP $type-$id (hasil kosong/429)"; continue; }
  url=$(python3 -c "import json,sys;print(json.loads(sys.argv[1])['url'])" "$pick")
  src=$(python3 -c "import json,sys;print(json.loads(sys.argv[1])['source'])" "$pick")
  w=$(python3 -c "import json,sys;print(json.loads(sys.argv[1])['w'])" "$pick")
  h=$(python3 -c "import json,sys;print(json.loads(sys.argv[1])['h'])" "$pick")
  ext=$(printf '%s' "$url" | grep -oE '\.(png|jpe?g|webp|gif)(\?|$)' | head -1 | tr -d '?')
  [ -z "$ext" ] && ext=".jpg"
  case "$ext" in .jpeg) ext=".jpg";; esac
  if [ "$type" = "logo" ]; then dest="$DEST/logos/$id$ext"; else dest="$DEST/campus/$id$ext"; fi
  curl -sL --max-time 60 -o "$dest" "$url"
  ftype=$(file -b --mime-type "$dest" 2>/dev/null)
  fsize=$(stat -c%s "$dest" 2>/dev/null || echo 0)
  case "$ftype" in image/*) ;; *) echo "BAD  $type-$id ($ftype $fsize B) -> hapus"; rm -f "$dest"; continue;; esac
  [ "$fsize" -lt 6000 ] && { echo "SMALL $type-$id (${fsize}B) -> hapus"; rm -f "$dest"; continue; }
  printf "%s\t%s\t%s\t%s\t%s\t%s\t%s\n" "$id" "$type" "${dest#$DEST}" "$url" "$src" "$w" "$h" >> "$TSV"
  echo "OK   $type-$id -> ${dest#$DEST} ($ftype, ${fsize}B, ${w}x${h}, src:$src)"
done
echo "HARVEST DONE"
