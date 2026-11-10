#!/usr/bin/env bash
# Bangun paket push untuk repo GitLab kampus-katalog (struktur standalone)
# dari file integrasi my-project. Transformasi balik import:
#   @/components/kampus/ -> @/app/components/
#   @/lib/kampus/        -> @/lib/
#   @/data/kampus-campuses.json -> @/public/data/campuses.json
#   /api/kampus-chat     -> /api/chat
set -euo pipefail
SRC=/home/z/my-project
STAGE=/tmp/kampus-push-pack
rm -rf "$STAGE"; mkdir -p "$STAGE/app/components" "$STAGE/lib" "$STAGE/app/api/chat" "$STAGE/app"

transform() { # src dst
  sed -e 's|@/components/kampus/|@/app/components/|g' \
      -e 's|@/lib/kampus/|@/lib/|g' \
      -e 's|@/data/kampus-campuses.json|@/public/data/campuses.json|g' \
      -e 's|/api/kampus-chat|/api/chat|g' \
      "$1" > "$2"
}

# components
for f in "$SRC"/src/components/kampus/*.tsx; do
  b=$(basename "$f")
  transform "$f" "$STAGE/app/components/$b"
done
# libs
for f in "$SRC"/src/lib/kampus/*; do
  b=$(basename "$f")
  transform "$f" "$STAGE/lib/$b"
done
# api route (kembali ke app/api/chat/route.ts)
transform "$SRC/src/app/api/kampus-chat/route.ts" "$STAGE/app/api/chat/route.ts"
# layout: kembalikan RegisterSW (produksi repo standalone)
transform "$SRC/src/app/layout.tsx" "$STAGE/app/layout.tsx"
sed -i 's|import "./globals.css";|import "./globals.css";\nimport RegisterSW from "@/app/components/RegisterSW";|' "$STAGE/app/layout.tsx"
sed -i 's|        {children}|        {children}\n        <RegisterSW />|' "$STAGE/app/layout.tsx"
# page + globals
transform "$SRC/src/app/page.tsx" "$STAGE/app/page.tsx"
transform "$SRC/src/app/globals.css" "$STAGE/app/globals.css"

echo "=== Paket push siap: ==="
find "$STAGE" -type f | sort
echo "=== RegisterSW di layout: ==="
grep -c "RegisterSW" "$STAGE/app/layout.tsx"
