#!/usr/bin/env bash
# Pulihkan integrasi kampus-katalog dari repo standalone GitLab (sudah di-fetch)
# ke struktur integrasi my-project — inverse dari kampus_push_pack.sh.
#   repo app/components/*.tsx -> my-project src/components/kampus/*.tsx
#   repo lib/*.{ts,js}        -> my-project src/lib/kampus/*
#   repo app/api/chat/route.ts -> my-project src/app/api/kampus-chat/route.ts
#   repo app/page.tsx, app/layout.tsx, app/globals.css -> my-project src/app/
#   repo public/assets/**, public/data/campuses.json, manifest, offline.html -> my-project/public/
# Transformasi import (repo -> integrasi):
#   @/app/components/ -> @/components/kampus/
#   @/lib/            -> @/lib/kampus/
#   /api/chat         -> /api/kampus-chat   (hindari bentrok api/chat nexus)
# Layout integrasi: RegisterSW dilepas (service worker hanya untuk build standalone produksi).
set -euo pipefail
REPO=/home/z/kampus-katalog
SRC=/home/z/my-project

[ -d "$REPO/app" ] || { echo "repo belum ada: $REPO"; exit 1; }

transform() { # src dst
  sed -e 's|@/app/components/|@/components/kampus/|g' \
      -e 's|@/lib/|@/lib/kampus/|g' \
      -e 's|/api/chat|/api/kampus-chat|g' \
      "$1" > "$2"
}

# components
mkdir -p "$SRC/src/components/kampus"
for f in "$REPO"/app/components/*.tsx; do
  transform "$f" "$SRC/src/components/kampus/$(basename "$f")"
done

# libs
mkdir -p "$SRC/src/lib/kampus"
for f in "$REPO"/lib/*.ts "$REPO"/lib/*.js; do
  [ -e "$f" ] || continue
  transform "$f" "$SRC/src/lib/kampus/$(basename "$f")"
done

# api route
mkdir -p "$SRC/src/app/api/kampus-chat"
transform "$REPO/app/api/chat/route.ts" "$SRC/src/app/api/kampus-chat/route.ts"

# page.tsx
transform "$REPO/app/page.tsx" "$SRC/src/app/page.tsx"

# globals.css (versi kampus menimpa — token Tailwind 4 kampus)
cp "$REPO/app/globals.css" "$SRC/src/app/globals.css"

# layout.tsx: tanpa RegisterSW (dev integrasi)
sed -e 's|@/app/components/|@/components/kampus/|g' \
    -e '/import RegisterSW/d' \
    "$REPO/app/layout.tsx" | sed '/^        <RegisterSW \/>$/d' > "$SRC/src/app/layout.tsx"

# public assets
mkdir -p "$SRC/public/data"
rsync -a --delete "$REPO/public/assets/" "$SRC/public/assets/"
cp "$REPO/public/data/campuses.json" "$SRC/public/data/campuses.json"
cp "$REPO/public/manifest.webmanifest" "$SRC/public/" 2>/dev/null || true
cp "$REPO/public/offline.html" "$SRC/public/" 2>/dev/null || true

echo "RESTORE OK: $(ls "$SRC/src/components/kampus" | wc -l) komponen, $(ls "$SRC/src/lib/kampus" | wc -l) lib"
