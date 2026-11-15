# R21 — Draft 3 Acceptance Tests (DRAFT — belum diterapkan ke verify_at.sh)

Status: draft only. verify_at.sh TIDAK diubah di R21. AT diaktifkan hanya setelah prereq fix landung.

## AT-SEC — POST /api/tasks tanpa auth di :3031 harus ditolak
- Temuan: control plane :3031 menerima POST /api/tasks tanpa token apa pun (tidak ada cek auth di src/index.ts).
- Prereq fix: cek token (header Authorization) pada route mutasi :3031; token dari env/ref, tidak di-log & tidak ditulis ke EVIDENCE.
- Langkah: 1) start service :3031; 2) POST /api/tasks TANPA header auth; 3) kontrol positif: POST dgn token valid.
- Expected: tanpa auth → HTTP 401 (atau 403) + error auth di body; dgn token valid → 201; keduanya dicatat sbg bukti.

## AT-PRV — POST /api/providers endpoint non-lokal → 400 endpoint_not_local
- Status: sudah berlaku (src/providers.ts:278) — AT ini formalisasi/regression guard ke verify_at.sh.
- Prereq fix: tidak ada (boleh langsung diaktifkan).
- Langkah: 1) start service; 2) POST /api/providers {"name":"bad","protocol":"openai","endpoint":"http://10.0.0.5:8000"}; 3) kontrol positif: endpoint http://127.0.0.1:<port> (mock lokal).
- Expected: non-lokal → HTTP 400 + reason "endpoint_not_local"; lokal → 2xx; tidak ada egress keluar (zero-egress).

## AT-HUNG-RECOVER — boot recovery mengubah hung→uncertain
- Temuan: recoverRunningTasks (src/db.ts:432) hanya menyentuh state='running'; task 'hung' tidak di-recovery saat boot.
- Prereq fix: perluas recovery ke state='hung' (hung→uncertain + event recovery from=hung to=uncertain).
- Langkah: 1) seed/ubah satu task AT ke state='hung'; 2) stop service; 3) start ulang; 4) GET /api/tasks/<id> + grep event recovery & log boot.
- Expected: setelah boot state='uncertain' (bukan hung), ada event recovery from=hung to=uncertain, counter recovery di log boot >0.

## Catatan aktivasi
Masuk verify_at.sh hanya setelah prereq fix masing-masing landung. Prioritas: AT-SEC > AT-HUNG-RECOVER > AT-PRV.
