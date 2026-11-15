# R07 — Executor Hang Audit (SIGSTOP/SIGCONT, pause timer, cancel-on-hung)

Tanggal: 2026-11-15 · Metode: audit statis src/executor.ts + src/index.ts + src/db.ts. Tanpa ubah kode.

## Mekanisme (terverifikasi)

- POST /api/tasks/:id/hang → `requestHang` (index.ts:607-611 → executor.ts:488-528): guard state=running + handle ada & belum hung (491-502) → SIGSTOP process group (504, fallback 507) → `hung=true; hungAt=now` (512-513) → `pauseTimers` (37-43): clearTimeout timeout+budget, deadline absolut → sisa relatif → transisi running→hung (db.ts:90-91 mengizinkan); jika transisi ditolak: revert penuh — hung=false, hungAt=null, resumeTimers, SIGCONT (519-526).
- POST /api/tasks/:id/resume → `requestResume` (index.ts:613-616 → executor.ts:530-570): SIGCONT (546) → akumulasi segmen hang `hungTotalMs += now-hungAt` (554-557) → `resumeTimers` (47-63): deadline di-restore, timer di-arm ulang dgn `Math.max(250, sisa)` → transisi hung→running.
- Cancel pada hung (445-468): SIGKILL efektif utk proses ter-STOP; `killProc` (84-97) kirim SIGCONT setelah sinyal bila hung (87-89); grace 3s → uncertain (457-463).
- Akunting runtime JUJUR utk jalur normal: `addRuntime(wallMs - hungTotalMs)` (199), durationMs sama (207), meta.json `hung_total_ms` transparan (245); proses mati SAAT hung ditutup sesinya sebelum akumulasi (191-195) — waktu hang tidak dibakar. Provider path tak punya RunHandle → hang/resume 409 jujur (499-501).

## 3 edge case teratas (berbukti, tanpa ubah kode)

1. **Revert requestResume tidak lengkap** (executor.ts:554-568): SIGCONT+akumulasi+`resumeTimers`+`hung=false` terjadi SEBELUM `transitionTo`; jika transisi ditolak (565), hanya SIGSTOP ulang (566) — timer timeout/budget TETAP berjalan saat proses ter-STOP, `hung=false` vs DB state="hung" (requestResume berikutnya 409 di 542, task stuck), dan jendela ter-STOP ulang tak masuk `hungTotalMs` → `wallMs - hungTotalMs` (199) overcount runtime = tidak jujur. Bandingkan revert requestHang yang penuh (519-526). Peluang rendah (hung→running diizinkan db.ts:91), tapi jalurnya cacat.
2. **Fallback hang hanya meng-STOP shell, bukan grup** (executor.ts:503-511): bila `process.kill(-pid)` gagal, fallback `r.proc.kill("SIGSTOP")` hanya sinyal leader setsid (sh wrapper); command task = CHILD sh (wrapper line 131: `exec >file 2>file` tanpa command tidak me-replace shell) → grup berisi sh+command; anak tetap berjalan penuh sementara state=hung, timer dipause, waktu tak dihitung → runtime UNDERCOUNT saat komputasi nyata berlanjut. `killProc` (80-83) konsisten grup; hang tidak.
3. **Hang diterima padahal cancel pending** (executor.ts:499-502): `requestHang` tidak cek `r.cancelRequested`; cancel saat running (424-438) menjadwalkan SIGKILL grace 3s; task bisa running→hung (515) lalu dibunuh timer cancel lama → final "cancelled" (221-224), transisi hung→cancelled sah (db.ts:91). API terakhir bilang 200 "hung/disuspend" sementara kill sudah terjadwal — tidak ada guard/event khusus interplay ini (akunting tetap jujur via 191-195).

## Verdict

Desain akunting hang jujur utk jalur normal (pause/resume/exit-while-hung/cancel-on-hung); 3 gap di atas bukti ada di baris spesifik — tidak diubah (mandat: laporan saja). Rekomendasi berikutnya: (a) revert requestResume = pause ulang timer + restore hungAt/hung; (b) gagalkan hang bila fallback grup tak tersedia; (c) tolak hang saat cancelRequested.
