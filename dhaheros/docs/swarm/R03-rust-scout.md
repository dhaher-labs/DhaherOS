# R03 Rust Scout — Rancangan Migrasi TS → Rust (G-BSTACK) — DRAFT, BUKAN KEPUTUSAN
> Status: RANCANGAN SAJA (role R03). G-BSTACK (Rust vs TS) TETAP OPEN — keputusan pemilik.
> Scope: read-only atas src/*.ts; tanpa instalasi toolchain (rustc/cargo absen — lihat ASSET_AUDIT).
> Basis: control plane TS (Bun+bun:sqlite, 18 file, verify_at 79/79 run-59) tetap jalur utama.

## Pemetaan modul → crate Rust hipotetis (Cargo workspace)
| Modul TS (baris) | Crate hipotetis | Isi utama (parity) | Dep hipotetis | Effort |
|---|---|---|---|---|
| index.ts (1061) | dhos-api | REST :3031, boot recovery, routing, validasi, SSE events | axum, tokio, serde | L |
| executor.ts (438) | dhos-exec | spawn, timeout/cancel, budget AT-12/RC-01, hang SIGSTOP/CONT, artifacts | tokio::process, libc | M |
| worker.ts (747) | dhos-worker | claim/heartbeat/report + CLI, seats.json, capability_context | clap, reqwest(local-only) | L |
| gateway.ts (254) | dhos-gateway | proxy :3032→:3031, token REFERENCE, token-bucket 429, deny audit | axum, tower | M |
| providers.ts (502) | dhos-providers | kontrak openai/anthropic, secret REFERENCE, origin pinning AT-30 | reqwest, serde | M |
| db.ts+entities+memory+org+knowledge | dhos-store | SQLite WAL, state machine, event append-only, entitas §9, ACL org | rusqlite, serde | L |
| scheduler.ts+flow.ts+paths.ts+adapters.ts | dhos-ops | trigger interval, flow runner sha256-diff, path guard, runtime adapter | tokio, sha2 | M |
| mock_*.ts+zai_local.ts | dhos-mock | mock lokal parity uji (zero-egress) | serde | S |

## Estimasi (S ≤3 hari; M 1–2 mgg; L ≥3 mgg)
L = dhos-api & dhos-store (porting state machine + race budget + seluruh AT tetap hijau); M = exec/gateway/providers/ops; S = mock. Total ±3 sprint untuk 8 crate; urutan strangler: gateway → exec → store → providers → worker → api (api terakhir, TS jalan paralel sampai AT hijau 2 run).

## Pemicu migrasi layak (semua WAJIB terpenuhi — bukan jadwal otomatis)
1. Bukti terukur (bukan spekulasi): p95 latency :3031 atau RSS jadi bottleneck nyata saat load worker paralel tinggi.
2. ≥2 fitur roadmap menuntut konkurensi/type-safety yang mahal di TS (budget race-free, executor multi-worker, sandboxing).
3. Strategi paritas AT siap: porting 79/79 AT + AT-RC-01/ENT/CC/PR tanpa sukses palsu, disetujui pemilik.
4. Toolchain tersedia di sandbox + deps vendored offline agar zero-egress tetap terjaga.
5. Rollback jelas: jalur TS dipertahankan (fitur baru tetap TS) hingga crate Rust lulus verify 2 run berturut-turut.

## Protokol bila G-BSTACK diaktifkan oleh pemilik
Satu crate per iterasi; event/audit & skema DB TIDAK berubah (kompatibel dhaheros.db lama); deps vendored; tiap crate wajib lulus verify_at sebelum lanjut; catat keputusan aktual di ADR R01 (bukan di sini).
