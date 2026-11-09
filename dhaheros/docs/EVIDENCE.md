# DhaherOS — EVIDENCE (verify_at.sh run-0)

- Timestamp: 2026-11-09T09:45:40+00:00
- Service: bun src/index.ts (fresh db, port 3031) — start/stop oleh script ini (pid di logs/service.pid, log: logs/service-verify.log)
- Db: data/dhaheros.db | Workspace uji: workspaces/ws-at* | Artefak: artifacts/<task_id>/
- Hasil: **11 PASS / 0 FAIL** (AT-01..AT-08, AT-11, AT-12 = mandated slice-1; AT-09 extra ringan)
- Metode: bash + curl (API) + python3 (cek langsung db/events & artefak). Tidak ada hasil diklaim tanpa perintah nyata.

| AT | Hasil | Bukti ringkas |
|---|---|---|
| AT-01 | PASS | id=283fe701-a270-4c62-84a5-5e556b374f4a state=succeeded; artifacts/283fe701-a270-4c62-84a5-5e556b374f4a/{stdout.txt,meta.json} ada; side-effect out.txt tervalidasi di workspace |
| AT-02 | PASS | setelah kill -9 + restart: state=uncertain (bukan succeeded); event recovery=1; boot log recovered=1 |
| AT-03 | PASS | state=failed, meta.timed_out=true, exit_code=137 (kill sesuai batas 2s; bukan sukses) |
| AT-04 | PASS | cancel http=202 → state=cancelled (terbedakan dari succeeded; proses dihentikan) |
| AT-05 | PASS | POST ditolak http=403; event task_denied(task_id=NULL) tercatat (count=1); tidak ada task dibuat |
| AT-06 | PASS | dua varian escape (absolut & ../) ditolak 403; file target tidak tercipta (absent/absent/absent); artefak hanya di dhaheros/artifacts/<task_id>/ |
| AT-07 | PASS | state=failed konsisten dgn exit_code=7; stdout tersimpan (exact-output-XYZ-777 ditemukan di artifacts/stdout.txt) |
| AT-08 | PASS | POST#1 http=201 id=07c92598-f6c4-401a-91ae-d64108d5c42d; POST#2 key sama http=200 → id sama (07c92598-f6c4-401a-91ae-d64108d5c42d, idempotent=true); baris db dgn key ts=1 |
| AT-09(extra) | PASS | task echo $FAKE_SECRET (service env memuat dummy): state=succeeded, stdout='value=' (env child bersih); leak artifacts=0 db=0; nilai secret tidak ditulis di sini |
| AT-11 | PASS | GET /api/tasks/283fe701-a270-4c62-84a5-5e556b374f4a → events API == events DB (task_created,task_running,task_started,task_succeeded,artifacts_written); urutan benar; artifacts_dir via API eksis di disk dgn task_command.sh+stdout.txt+meta.json (task→events→artifacts tertelusur) |
| AT-12 | PASS | POST timeout_sec=601 → http=400 + pesan stop cap 600; event task_denied(timeout_cap_exceeded) count=1 |

## Catatan
- AT-02: restart = SIGKILL ke service lalu start ulang dgn db yang sama; recovery menandai running→uncertain + event recovery (tanpa sukses palsu).
- Executor membungkus command dgn 'exec >stdout.txt 2>stderr.txt' ke artifacts dir (script tersimpan sbg task_command.sh) — workaround bug pipe Bun 1.3.14 saat kill(); bukti stdout/exit tetap lengkap.
- AT-09: service dijalankan dengan env dummy FAKE_SECRET; child executor sengaja env bersih (PATH/HOME) — nilai dummy diverifikasi TIDAK ada di artifacts/events/db (nilai tidak dicantumkan di file ini).
- Script ini exit non-zero bila ada FAIL. Reproduksi: `bash verify_at.sh`.
