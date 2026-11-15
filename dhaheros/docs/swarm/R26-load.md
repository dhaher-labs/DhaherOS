# R26 — Load Tester ringan read-only (run-60w5, 2026-11-15 14:47 UTC)

**Metode:** 200 GET beruntun (bash loop, curl `--max-time 3`, `%{time_total}`) selang-seling 100× `GET /api/tasks?limit=20` + 100× `GET /api/events?limit=50` langsung ke control plane `127.0.0.1:3031` (pola R18). Tanpa POST; bukti read-only: tabel events 457→457 (delta 0) setelah total 220 GET.

## Lingkungan (degraded level-layanan ditemui, AT-DE-01)
- 14:42–14:46Z churn oleh agent lain: `ops/daemon_health.log` = beberapa start/stop detik-an + kill-switch `ops/.daemon.stop` (14:42:24 & 14:45:58, supervisor exit tanpa resurrect); gateway :3032 ikut mati (probe conn refused/000). Selama window `/api/health` UNREACHABLE = perilaku degraded paling nyata (service-level, bukan handler).
- Saat uji (14:47:18Z) `/api/health` → HTTP 200 `status=ok, degraded_reasons=[]` (baseline ok); db live: 0 event health_degraded/recovered (AT-DE-01 tervalidasi di db scratch — EVIDENCE.md:85).

## Latency 200× beruntun (semua HTTP 200; 0×5xx, 0×4xx, 0×timeout)
| Metrik | tasks?limit=20 (100×) | events?limit=50 (100×) | gabungan (200×) |
|---|---|---|---|
| rata-rata | 0.551 ms | 0.626 ms | 0.589 ms |
| p95 kasar | 0.622 ms | 0.764 ms | **0.732 ms** |
| max | 1.032 ms | 1.583 ms | 1.583 ms |

Total wall 200 GET beruntun: 1.28 s (≈156 req/s sequential). Payload: tasks 31.3 KB (43 row — `?limit=20` TETAP diabaikan; temuan R18 berlanjut, tabel tumbuh 38→43), events 20.9 KB (50 row, limit dihormati).

## Sampel gateway :3032 (20× token, 20/20 HTTP 200, 0 write audit — events tetap 457)
avg 1.279 ms, p95 1.333 ms, max 5.896 ms → overhead +≈0.7 ms vs langsung. Rate-limit 60/mnt (burst 60) per-IP ⇒ 200 GET beruntun via gateway akan menghasilkan ~140× 429 by-design (degradasi graceful; sengaja tidak dieksekusi penuh utk hindari churn audit db live).

## Kesimpulan & rekomendasi
1. Beban ringan 200 GET: **tidak ada 5xx / timeout / degradasi handler** — p95 kasar 0.73 ms (sub-ms stabil), error count 0/200.
2. Degraded behavior nyata hanya di level layanan: service unreachable saat churn maintenance 14:42–14:46Z (health tak bisa dijangkau = liveness gagal dari luar), pulih ok 14:47Z.
3. Rec lama tetap: `listTasks` tanpa LIMIT → tiap GET /api/tasks serialisasi seluruh tabel (43 row/31 KB, O(n) saat tabel tumbuh); gateway belum masuk supervisor (celah #2 presence.json) → SPOF lapisan akses terbukti mati bersama churn.
