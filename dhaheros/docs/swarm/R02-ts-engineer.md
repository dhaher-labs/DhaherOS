# R02 — TS Engineer (Task 60w1-b)

## Apa diubah
`src/adapters.ts` — fungsi `adapterForTask()`: menghapus non-null assertion `!`
pada fallback `resolveAdapter("bun")!` (error-handling gap + type-narrowing).

## Sebelum
```ts
return resolveAdapter(runtime ?? "bun") ?? resolveAdapter("bun")!;
```
Jika binari `bun` gagal `--version`, `null` dikasting jadi `RuntimeAdapter` →
pemanggil (worker.ts:567, executor.ts:105) crash dengan TypeError opaque
`Cannot read properties of null` saat membaca `adapter.bin`.

## Sesudah
```ts
const a = resolveAdapter(runtime ?? "bun") ?? resolveAdapter("bun");
if (!a) throw new Error(`adapter runtime tidak tersedia: '${runtime ?? "bun"}' (fallback 'bun' juga gagal)`);
return a;
```
Narrowing eksplisit TS (`if (!a) throw`) → `a` ter-narrow `RuntimeAdapter`
tanpa assertion; kegagalan runtime kini error deskriptif di batas adapter.
Kontrak API tidak berubah (signature & tipe return sama, 0 pemanggil diubah).

## Bukti
```
$ bun build --target=bun src/index.ts src/flow.ts src/adapters.ts --outdir /tmp/sw-r02
Bundled 14 modules in 9ms
  index.js 130.0 KB | flow.js 6.0 KB | adapters.js 0.94 KB
EXIT=0   (0 error)
```
Cakupan: hanya `src/adapters.ts`; tidak menyentuh PROGRESS/worklog/ROLE_MATRIX/
EVIDENCE/verify_at.sh; tidak push/fetch; reversible (satu fungsi, revert trivial).
