# R25 — Perf Analisis Executor (statis, run-60w5-d)

**Skop:** src/executor.ts (control plane) + src/flow.ts (flow runner CLI). Analisis statis + rancangan benchmark — TIDAK dijalankan (mandat).

## Temuan statis
1. **Snapshot sha256 = 2× full-read workspace (flow.ts:63–76, dipanggil L131 & L148)** — `walk()` membaca SELURUH byte tiap file utk sha256, dijalankan 2× (before+after): workspace 1 GB ≈ 2 GB read+hash sinkron, blocking. Tidak ada cache mtime/size → ubah 1 file pun tetap re-hash semuanya (O(total bytes)). **Outdir besar TIDAK berdampak**: L67 skip `OUT_ABS` dari walk; yang menentukan = ukuran *workspace*.
2. **diffManifests (flow.ts:78–87)** — lookup `k in obj` ×2 + 3× sort O(n log n); 100k file → 200k string path + sort; Map/Set lebih cepat.
3. **I/O sinkron jalur panas executor.ts** — post-exit `readFileSync` stdout/stderr PENUH ke memori (L201–206) padahal hanya dipakai `stdout.length`/`stderr_bytes` → stdout 100 MB ≈ spike RSS ~200 MB (Buffer+string UTF-16). Catatan: `stdout.length` = code-unit, bukan byte. Saran: `statSync().size`. writeFileSync meta.json pretty-print (L250) + llm_response.json (L355) menambah alokasi O(size), minor.
4. **Alokasi per step/run murah** — 1 string script, 2 timer, 1 RunHandle/StepResult, 3–4 insertEvent (SQLite sync); overhead spawn setsid+sh ~2–5 ms/step (perlu diukur).
5. **runProviderTask** — writes JSON pretty ×2; O(size respons LLM), tidak di jalur spawn.

## Rancangan benchmark (dokumen; eksekusi milik owner)
- `bench/flow-snapshot-bench.ts`: workspace sintetis {100/1k/10k file} × {1KB/64KB/1MB}; ukur ms+RSS per fase walk(before)/steps/walk(after)/diff; 5 run, ambil median; variasi "ubah 1/N file" utk membuktikan cost diff tetap full-hash.
- `bench/executor-io-bench.ts`: task `dd if=/dev/zero bs=1M count={1,10,100}` → durasi post-exit read + peak heap vs baseline `true`.
- `bench/step-overhead-bench.ts`: 100 step no-op → ms/step (spawn+mkdir+write script); hyperfine utk end-to-end `bun src/flow.ts`.
- Metrik: wall ms/fase, peak RSS, ΔheapUsed (Bun.gc(true) sebelum sampel). Target: overhead/step <10 ms; throughput snapshot >500 MB/s; read post-exit <50 ms/10 MB.

## Rekomendasi
1. Cache manifest {path→mtimeMs,size,sha} di outdir; hash ulang hanya file berubah → snapshot ke-2 jadi O(changed).
2. Ganti readFileSync stdout/stderr dgn statSync size (buang full-read dari jalur panas).
3. Opsional utk workspace >100 MB: hashing paralel ter-chunk / Bun.file streaming.

*Referensi baris: checkout dhaheros 2026-11-13; bukan pengeditan kode.*
