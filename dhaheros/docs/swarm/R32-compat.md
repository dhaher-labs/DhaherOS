# R32 Compat Report — DhaherOS runtime check
Tanggal: 2026-02-23 · Scope: /home/z/my-project/dhaheros/src (15 modul, zero external deps)

## Versi runtime
- bun : 1.3.14
- node: v24.22.2

## Hasil compile
- `bun build --target=bun src/index.ts` → EXIT 0, 0 error, 15 modul, bundle 152.71 KB (PASS)
- Bonus: `bun build --target=node src/index.ts` → EXIT 0, 152.66 KB (compile-only)

## Audit API
- `Bun.serve` 5 call site (index.ts:1101, gateway.ts:160, mock_openai.ts:13, mock_anthropic.ts:13, mock_provider.ts:10).
  Semua pakai nama opsi stabil `port` + `fetch` (+ `hostname` hanya di gateway); TIDAK ada opsi lama/deprekasi-prone (mis. handler `http` gaya lama). PASS.
- `node:fs` sync: 9 file import `node:fs` (existsSync/statSync/readFileSync/writeFileSync/mkdirSync/readdirSync/copyFileSync) — semua API stabil, tidak ada yang deprekasi. PASS.
- `Bun.spawnSync` (adapters.ts:35) — API stabil Bun. PASS.

## Risiko (2)
1. **Blocking event loop**: fs sync dipanggil di jalur request control-plane/gateway (index.ts:105 existsSync per-request, gateway.ts:87, db.ts mkdirSync saat boot). Di bawah load, I/O disk sync bisa menahan event loop Bun — migrasi ke `node:fs/promises` di hot path disarankan.
2. **Compile ≠ runtime di Node**: `server.requestIP(req)` (gateway.ts:166) khusus Bun; bundle --target=node sukses tapi gateway tidak akan jalan di Node v24. Selain itu 3 mock server bind tanpa `hostname` (≈0.0.0.0) vs gateway eksplisit 127.0.0.1 — potensi drift perilaku antar versi Bun.

## Verdict
- KOMPATIBEL untuk Bun 1.3.x (target runtime utama). Tidak ada API deprekasi ditemukan; risiko bersifat performa/portabilitas, bukan breakage.
