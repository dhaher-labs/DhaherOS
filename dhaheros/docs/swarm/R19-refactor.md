# R19 — Refactor Kecil Aman (memory.ts)

## Target
Duplikasi literal daftar kolom SELECT pada src/memory.ts → named const `MEMORY_COLS`.
Literal 10 kolom (`id, scope, label, subject, content, source_ref, created_at,
updated_at, status, revoked_at`) tadinya tertulis identik di 3 query (rawan drift
saat skema berubah): listMemory (2 varian) + getMemory (1).

## Sebelum
- 3× literal `SELECT id, scope, label, ..., revoked_at FROM memory_records ...`
  di-hardcode terpisah (baris 184, 192, 205 versi lama).
- Perubahan skema memory_records harus disunting di 3 tempat.

## Sesudah
- const `MEMORY_COLS` tunggal (memory.ts:55-56) + 3 query memakai `SELECT ${MEMORY_COLS}`.
- Perilaku runtime identik: string SQL hasil diverifikasi byte-identik dgn
  literal asli ("COLUMNS IDENTICAL"); tidak ada perubahan logika/ACL/lifecycle.

## Dampak
- Diff: 8 insertions(+), 3 deletions(-) = 11 baris (< batas 20). Hanya src/memory.ts.

## Bukti build
- `bun build --target=bun src/index.ts src/knowledge.ts src/memory.ts --outdir /tmp/sw-r19`
  → "Bundled 15 modules in 8ms", 0 error; output: index.js 152.13 KB,
  knowledge.js 20.1 KB, memory.js 17.79 KB.
