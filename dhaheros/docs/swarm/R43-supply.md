# R43 — Supply-Chain Audit (task 60w9-b)
2026-11-15 · Read-only · Bukti file:line · ✅ OK / ⚠️ risiko / ❌ gap · Lingkup: /home/z/my-project/dhaheros @ cc96185 (main); `git remote -v` = 0 remotes → tidak ada repo publik DhaherOS yang dapat diaudit dari sandbox (fetch dilarang mandate).

**package.json vs kode**
❌ Terpakai tak tercatat: `await import("z-ai-web-dev-sdk")` (src/zai_local.ts:70) — jalur LLM utama (dipakai providers.ts:35, executor.ts:13) — TIDAK dideklarasikan di package.json (tanpa kunci dependencies/devDependencies) dan TIDAK tercatat di DEPENDENCY_INVENTORY.md:38 yang berklaim "tanpa package eksternal" (klaim kedaluwarsa sejak run-60b).
✅ Import statis lain 100% native/lokal: scan unik specifier di src/, ops/, verify_at.sh → hanya `bun:sqlite`, `node:*`, `./` (0 bare specifier selain z-ai di atas); ops/backup.sh:69 `require("bun:sqlite")` native.
✅ verify_at.sh hanya memanggil binari sesuai inventory (curl/fuser/pkill/bun; verify_at.sh:50,75,1213,1481); `node` tidak dipanggil — konsisten DEPENDENCY_INVENTORY.md:54.

**Lockfile & versi pin**
⚠️ Tidak ada lockfile di dhaheros/ (bun.lockb/bun.lock/package-lock.json/yarn.lock = tidak ada); z-ai-web-dev-sdk di-resolve via hoisting induk `/home/z/my-project/node_modules` (bun -e require.resolve terverifikasi) → versi dikuasai bun.lock workspace root (template Next.js, di luar repo B), bukan manifest dhaheros. Terpasang: z-ai-web-dev-sdk 0.0.18.
✅ Depensi deklarasi = 0 → tidak ada pola pin (`^`/exact) dalam manifest untuk diaudit; satu-satunya permukaan tak-pin adalah depensi implisit di atas (mitigasi: wrapper zai_local fail-clean, zai_local.ts:15-33).

**Lisensi**
⚠️ package.json tanpa field `license` (hanya private:true, tidak ada "UNLICENSED" eksplisit). Depensi implisit z-ai-web-dev-sdk@0.0.18 = ISC (node_modules/z-ai-web-dev-sdk/package.json); runtime Bun 1.3.14 (inventory:14) = MIT; binari verify (python3/curl) lisensi standar sandbox.

**Rekomendasi (pemilik; saya read-only)**
1. Deklarasikan `z-ai-web-dev-sdk` di package.json dengan pin exact `"0.0.18"` ATAU catat eksplisit sebagai platform-provided dependency di DEPENDENCY_INVENTORY.md.
2. Perbarui DEPENDENCY_INVENTORY.md:38 — klaim "tanpa package eksternal" kini tidak akurat.
3. Saat DL-27 (SBOM): sertakan depensi implisit + lisensi ISC; tambah `"license": "UNLICENSED"` eksplisit di package.json.
