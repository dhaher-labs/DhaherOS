# R103 — SQLite specialist (task 60w21-b)

## Diff (src/db.ts, boot pragma section saja — +6 baris)
```diff
 export const db = new Database(`${DATA_DIR}/dhaheros.db`);
 db.exec("PRAGMA journal_mode = WAL;");
+// R103: pragma tuning aman — busy_timeout (ms) mencegah error "database is locked"
+// saat lock WAL singkat; foreign_keys=ON utk integritas referensial.
+// Keduanya per-connection (reset saat reopen), wajib diset di boot. R93 belum ubah
+// synchronous/WAL autocheckpoint — menunggu eksperimen durabilitas.
+db.exec("PRAGMA busy_timeout = 5000;");
+db.exec("PRAGMA foreign_keys = ON;");
```

## Bukti
- `bun build --target=bun src/index.ts src/db.ts --outdir /tmp/sw-r103` → 0 error, EXIT=0 (13 modules, index.js 128.24 KB + db.js 11.89 KB).
- Runtime check (DB throwaway di /tmp): `PRAGMA busy_timeout` → {timeout: 5000}; `PRAGMA foreign_keys` → {foreign_keys: 1}.

## Alasan
- busy_timeout=5000: toleransi lock singkat pada akses konkuren (BEGIN IMMEDIATE budget) tanpa meniadakan WAL.
- foreign_keys=ON: integritas referensial aman — schema saat ini tanpa FK, jadi tanpa efek samping.
- synchronous/WAL autocheckpoint TIDAK diubah — menunggu eksperimen R93.
