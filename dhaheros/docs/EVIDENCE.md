# DhaherOS — EVIDENCE (verify_at.sh run-2, Fase 2 flow executor)

- Timestamp: 2026-11-09T10:25:10+00:00
- Service: bun src/index.ts (fresh db, port 3031) — start/stop oleh script ini (pid di logs/service.pid, log: logs/service-verify.log)
- Db: data/dhaheros.db | Workspace uji: workspaces/ws-at* | Artefak: artifacts/<task_id>/
- Hasil: **21 PASS / 0 FAIL** (AT-01..AT-08, AT-11, AT-12 = mandated slice-1; AT-13/13b/14/15/16 = slice-2; AT-19/20 = Fase 2 flow; AT-09/17/18/21 extra)
- Metode: bash + curl (API) + python3 (cek langsung db/events & artefak). Tidak ada hasil diklaim tanpa perintah nyata.

| AT | Hasil | Bukti ringkas |
|---|---|---|
| AT-01 | PASS | id=3f8e3c2e-cc85-4e38-ac6d-3d143e083e50 state=succeeded; artifacts/3f8e3c2e-cc85-4e38-ac6d-3d143e083e50/{stdout.txt,meta.json} ada; side-effect out.txt tervalidasi di workspace |
| AT-02 | PASS | setelah kill -9 + restart: state=uncertain (bukan succeeded); event recovery=1; boot log recovered=1 |
| AT-03 | PASS | state=failed, meta.timed_out=true, exit_code=137 (kill sesuai batas 2s; bukan sukses) |
| AT-04 | PASS | cancel http=202 → state=cancelled (terbedakan dari succeeded; proses dihentikan) |
| AT-05 | PASS | POST ditolak http=403; event task_denied(task_id=NULL) tercatat (count=1); tidak ada task dibuat |
| AT-06 | PASS | dua varian escape (absolut & ../) ditolak 403; file target tidak tercipta (absent/absent/absent); artefak hanya di dhaheros/artifacts/<task_id>/ |
| AT-07 | PASS | state=failed konsisten dgn exit_code=7; stdout tersimpan (exact-output-XYZ-777 ditemukan di artifacts/stdout.txt) |
| AT-08 | PASS | POST#1 http=201 id=b66cbc2d-8e06-456a-bfb6-80a2d3c6c65a; POST#2 key sama http=200 → id sama (b66cbc2d-8e06-456a-bfb6-80a2d3c6c65a, idempotent=true); baris db dgn key ts=1 |
| AT-09(extra) | PASS | task echo $FAKE_SECRET (service env memuat dummy): state=succeeded, stdout='value=' (env child bersih); leak artifacts=0 db=0; nilai secret tidak ditulis di sini |
| AT-11 | PASS | GET /api/tasks/3f8e3c2e-cc85-4e38-ac6d-3d143e083e50 → events API == events DB (task_created,task_running,task_started,task_succeeded,artifacts_written); urutan benar; artifacts_dir via API eksis di disk dgn task_command.sh+stdout.txt+meta.json (task→events→artifacts tertelusur) |
| AT-12 | PASS | POST timeout_sec=601 → http=400 + pesan stop cap 600; event task_denied(timeout_cap_exceeded) count=1 |
| AT-13 | PASS | retry http=202 → attempt=2 + event task_retry; POST ulang key sama http=200 id sama (9d0d91e5-fc9a-4c6f-8dfd-59ffb33318ba); baris dgn key=1 (tanpa duplikat); state akhir=failed konsisten exit 1 |
| AT-13b | PASS | retry task tanpa key → http=409 + event retry_denied(non_idempotent) count=1 (prinsip: retry hanya bila idempotensi diketahui) |
| AT-14 | PASS | budget_sec=2 vs sleep 6 → state=failed dgn alasan budget_exhausted (event count=1); runtime terpakai=2001ms; retry http=409 + retry_denied(budget_exhausted) count=1 |
| AT-15 | PASS | cancel task sudah succeeded → http=409 + event transition_denied count=1 (transisi invalid via API ditolak & ter-audit) |
| AT-16 | PASS | (a) reconcile tanpa key → http=409, tetap uncertain, reconcile_denied(non_idempotent_needs_human)=1; (b) uncertain dgn key → reconcile http=202 → re-run idempoten → succeeded, attempt=2, event task_reconciled=1, recon.txt tervalidasi |
| AT-17(extra) | PASS | GET /api/events?from..to → in-range=73, out-range=0; GET /api/events/summary → count+by_type = db (75 11 vs 75 11) |
| AT-18(extra) | PASS | runtime_used_ms=2000 >= cap global 1s → POST http=403 'budget global habis' + event task_denied(global_budget_exhausted) count=1; tidak ada task dibuat (rows=0) |
| AT-19 | PASS | flow 3 step via task (control plane pengorbit): task state=succeeded; report.json final=succeeded + 3/3 step succeeded; diff akurat (+baru.txt ~data.txt -lama.txt); artefak per step (out/steps/*/stdout.txt) ada |
| AT-20 | PASS | step 'gagal' exit 5 → alur berhenti: report final=failed + alasan jelas; 'tidak-jalan' status=skipped & n.txt TIDAK tercipta; x.txt (step sukses) tetap ada; bukti per-step lengkap |
| AT-21(extra) | PASS | GET /api/tasks/b978ea98-dda2-4a38-879d-c2077064b9bf → state=succeeded + events lengkap (task_created→…→artifacts_written) + artifacts stdout/meta; laporan flow tertelusur lewat API kontrol |

## Catatan
- AT-02: restart = SIGKILL ke service lalu start ulang dgn db yang sama; recovery menandai running→uncertain + event recovery (tanpa sukses palsu).
- Executor membungkus command dgn 'exec >stdout.txt 2>stderr.txt' ke artifacts dir (script tersimpan sbg task_command.sh) — workaround bug pipe Bun 1.3.14 saat kill(); bukti stdout/exit tetap lengkap.
- AT-09: service dijalankan dengan env dummy FAKE_SECRET; child executor sengaja env bersih (PATH/HOME) — nilai dummy diverifikasi TIDAK ada di artifacts/events/db (nilai tidak dicantumkan di file ini).
- Slice-2 (run-1): (1) retry idempotent — hanya bila task punya idempotency_key, state failed/uncertain, dan budget tersisa (AT-13/13b); (2) rekonsiliasi uncertain — re-run idempoten satu-satunya jalur otomatis yang sah, tanpa key tetap uncertain (AT-16); (3) budget AT-12 penuh — per-task (timer mid-run kill + failed budget_exhausted, retry ditolak) dan global (cap total runtime, task baru ditolak; override env DHOS_GLOBAL_BUDGET_SEC utk uji) (AT-14/18); (4) transisi invalid via API → 409 + event transition_denied ter-audit (AT-15); (5) audit query API — GET /api/events?from&to + GET /api/events/summary (AT-17). Validasi criteria tetap catatan manusia (tidak ada auto-eval).
- Fase 2 (run-2): alur executor nyata 'src/flow.ts' — step bernama berurutan di workspace, artefak per step (out/steps/<nn>-<name>/), diff snapshot sha256 sebelum/sesudah (outdir di-exclude dari snapshot), laporan report.json (status per step + diff + alasan); komposisi: flow dijalankan SEBAGAI TASK lewat control plane :3031 (timeout/cancel/budget/recovery berlaku juga utk flow). AT-19 happy-path+diff, AT-20 fail-stop (sisa step skipped, tanpa efek), AT-21 traceability via API.
- Script ini exit non-zero bila ada FAIL. Reproduksi: `bash verify_at.sh`.
