# R17 — Audit Ergonomi CLI (60w4-b)
Scope: `src/worker.ts` (mode CLI) + `ops/*.sh` (4 skrip). Metode: baca kode + uji CLI **read-only**
(`DHOS_DATA_DIR=/tmp/r17-audit-data`, server uji `:59999` mati → mustahil claim; `:3031` down saat uji; bun 1.3.14).
Tidak ada edit kode; satu-satunya tulis di repo = file ini (satu direktori uji tak sengaja `bogus-mode-x/` dari temuan #10 sudah dihapus).

## Temuan (berbukti output)
1. **Help OK**: `bun src/worker.ts --help` → exit=0, USAGE jelas (flag/default/wajib) — tapi exit code (0/2/3/4) tak didokumentasikan.
2. **Exit code worker konsisten** (kode L738-739): 0=ok/no-claim, 2=usage/validasi, 3=task tak terbaca pasca-claim, 4=exec/report gagal.
3. **Usage saat error ke stdout, bukan stderr**: `bun src/worker.ts` (no-args) → exit=2, stdout=916 B, stderr=0 B.
4. **Flag tak dikenal diabaikan diam** (parseArgs L505-518 tanpa else-error): `bun src/worker.ts --unknown-flag` → exit=2 tanpa menyebut flag salah; `--dry-run` pun akan diabaikan diam.
5. **Server unreachable salah sinyal (mayor)**: `--server http://127.0.0.1:59999 --once` → "[worker] tidak ada task planned yang cocok dgn seat — selesai (tanpa klaim)" **exit=0**. Retry 3x diam (L643-647); `apiJson` swallow error fetch (L551-552) → unreachable ≡ "tidak ada task".
6. **Pesan validasi kurang spesifik**: stderr `[worker] --worker-id, --org, --subject wajib` (tidak bilang mana yang hilang). Bandingkan unknown seat yang actionable: `[worker] seat tidak dikenal di runtimes/blackhornet/seats.json: ghost-seat` exit=2 ✓.
7. **Arg numerik tak divalidasi**: `--poll abc` → diam jadi 2 (`|| 2`, L513); `--heartbeat abc` → NaN → heartbeat mati diam (L514).
8. **--help punya side-effect DB**: import `db.ts` membuat+schema DB (DB di /tmp audit berisi tabel tasks/events/task_workers walau hanya --help). Help seharusnya bebas DB.
9. **ops/*.sh: nol dukungan `--help`/`-h`/`--dry-run`** (rg di 4 skrip → exit=1 no-match); semua lolos `bash -n`.
10. **backup.sh: kata pertama selalu ditelan** — validasi `restore` baik (no-args → "backup_dir tidak valid: '' (butuh dhaheros.db di dalamnya)" exit=1 ✓), TAPI `bash ops/backup.sh bogus-mode-x` diam-diam menjalankan **backup penuh** ke `./bogus-mode-x/` exit=0 ("OK — bogus-mode-x db=438272 bytes, method=vacuum_into"). Typo → backup tak diminta.
11. **start/stop_daemon**: argumen tak dikenal diabaikan (hanya `--foreground`); `start_daemon.sh` exit=0 walau CP "belum siap setelah 20s" (L79). `stop_safely.sh` destruktif (`rm -f data/dhaheros.db`, L61) tanpa guard.

## Rekomendasi (next actions, belum diimplementasi)
- worker.ts: usage→stderr saat error; error eksplisit utk flag tak dikenal; exit ≠0 (mis. 3) + pesan "control plane tak merespons" saat unreachable; validasi angka; **--dry-run** (tampilkan task kandidat + aksi claim/report tanpa POST); tulis tabel exit code di USAGE.
- ops: `usage()` + `--help/-h` di 4 skrip; backup.sh wajib subcommand eksplisit (tolak argumen asing) + `--dry-run` (cetak dest/method/counts); start_daemon exit≠0 bila CP gagal siap; stop_safely butuh konfirmasi (`--yes`).
