# R33 — Flake Hunter: audit statik verify_at.sh (TIDAK dijalankan)
Skrip monolitik tanpa seleksi AT (tidak ada arg CLI) → tak ada AT tunggal dieksekusi. Pola rapuh: fixed sleep, fuser no-op+sleep, single-shot read, equality hitungan kumulatif, asumsi urutan event, timestamp race.

## Daftar AT paling berisiko flaky (baris — kenapa)
1. AT-GW-02 (2148–2199): equality event non-gateway BEFORE→AFTER hanya sleep 0.4; fix `DELETE FROM schedules` (2152–2156) diakui flaky run-59c (332→338) — residu: task trigger interval 2s in-flight masih menulis event dalam window; tulis db sambil service hidup → SQLITE_BUSY diam (2>/dev/null).
2. Blok AT-PR/ZAI/BH/MEM/WK (1640–2145), terparah AT-BH-05 (1847–1876): schedule "sc-ok" (interval 2s) masih AKTIF (dihapus baru di 2152) → equality kumulatif NT05A→NT05B bisa keganggu trigger + ev_count rawan BUSY diam.
3. AT-41 (680–704): state_of SEKALI langsung setelah POST tanpa wait_state → "running" saat lambat = FAIL palsu; get_field task_started serupa.
4. AT-SC-02/04/05/06/07 (1370–1469): sleep tetap 5/3/4 dtk vs tick 1 dtk + window 2 dtk; perbandingan satu-sampel (T4=T4b, A4=B4, T5b>T5, KW1>KW0, DELTA6≤4, SK7≥1) — 1 tick meleset = FAIL; DELTA6≤4 pecah saat catch-up burst.
5. AT-02 (181–190) & AT-16 (494–501): state dibaca SEKALI setelah kill+restart (recovery async) → race "uncertain"; AT-16 plus pkill -xf "sleep 10" + sleep 0.5 (orphan race).
6. AT-17 (520–538): equality persis summary API vs count db + NOW17 dipotong detik — event nyasar antara 2 read = FAIL (timestamp race).
7. AT-WK-02 (2100–2116): wajib HB2≥1 dgn heartbeat 1 dtk vs task ~1 dtk — jitter → 0 heartbeat = FAIL.
8. AT-14 (459): RUN14≥1900ms kaku vs budget 2 dtk — kill timer bisa <1900ms di bawah beban.
9. AT-HG-01/02 (2794–2830): freeze stdout window tetap (2s/1.5s) + aritmetika wall clock konstanta 3500/10000 & DUR≥8000 — rapuh jitter.
10. AT-RC-01 (2741–2751): dua POST paralel wajib tepat 1×201+1×403 — reservasi 1s lepas sebelum racer B → 2×201 = FAIL.
11. Port: mock 4511/4512 (1213–1221) & 4521/4522 (1481–1489) TANPA pre-kill → mock basi run lalu pegang port, health poll lolos, kill malah PID baru yg gagal bind; fuser no-op env ini (110–113, 75, 2163); shutdown bersih via pkill -xf nama command (2564–2568) rapuh.
12. AT-GR-01 (2696–2722): sleep 1 anti-EADDRINUSE padahal fuser no-op; syarat eskalasi=0 dalam grace 5 dtk — beban tinggi bisa meleset.
13. AT-ZAI-01 (1662–1667): LLM nyata via SDK lokal — dependensi eksternal 90 dtk (availability/latency).
14. AT-ENT-01 (2436–2437): sleep 0.5 lalu baca "planned" sekali; release via cancel-hook — race.

## Rekomendasi
Ganti equality kumulatif → delta scoped per task_id; wait_state untuk semua baca state; pre-kill port mock; jangan tulis db langsung sambil service hidup (pakai API/disable scheduler via API).
