# R102 — Shell Robustness: ops/backup.sh (task 60w21-a)

**Temuan R17 (fixed):** `bash ops/backup.sh bogus-arg` diam-diam dianggap `dest_dir` → menjalankan backup penuh ke folder relatif "bogus-arg" (tanpa validasi, tanpa error).

**Perubahan (hanya ops/backup.sh, diff +13/-0 baris):**
1. Tambah `usage()` (2 baris teks bantuan: `--help | [dest_dir] | restore`).
2. Validasi argumen minimal via `case` setelah parse `mode`: `-h|--help` → usage + exit 0; `restore`/tanpa argumen → jalur lama utuh; dest_dir backup kini WAJIB path absolut (`/*`); selain itu → pesan bogus ke stderr + usage, **exit 2**, backup TIDAK dijalankan.
3. Header comment Mode ditambah 1 baris dokumentasi `--help`/exit 2.

**Kompatibilitas:** verify_at.sh (AT-BK-01/02) memanggil `backup.sh "$ROOT/backups/at-verify-58b"` (path absolut) → tetap lolos validasi; blok restore tidak disentuh. Tidak ada file lain yang diubah; tidak ada cron/push; /home/z/blackhornet tidak disentuh.

**Hasil uji (PASS):**
- `bash ops/backup.sh --help` → **exit 0**, usage tampil.
- `bash ops/backup.sh bogus-arg` → **exit 2**, stderr berisi pesan bogus + usage; TIDAK ada backup penuh: tidak ada dir `bogus-arg/`, `ops/bogus-arg/`, `backups/bogus-arg/` yang tercipta.
- Regresi: `bash -n` OK; path arg restore (no-args / bk tak ada / bk tanpa dhaheros.db) → tetap exit 1 (perilaku lama utuh, tidak ada copy terjadi — live data/ tidak disentuh).

**Next:** (opsional) iterasi berikutnya bisa menambah tolak `$#`>3 pada mode backup + opsi `--dry-run`.

## Bukti output

```
$ bash -n ops/backup.sh && echo SYNTAX_OK
SYNTAX_OK

$ bash ops/backup.sh --help; echo rc=$?
Usage: bash ops/backup.sh [--help | [dest_dir] | restore <backup_dir> <scratch_root>]
  --help → bantuan (exit 0) | [dest_dir] → snapshot backup (dest_dir WAJIB path absolut) | restore <bk> <scratch>
rc=0

$ bash ops/backup.sh bogus-arg; echo rc=$?
backup.sh: argumen bogus: 'bogus-arg' (dest_dir harus path absolut; lihat --help)   # stderr
Usage: bash ops/backup.sh [--help | [dest_dir] | restore <backup_dir> <scratch_root>]   # stderr
rc=2
$ ls bogus-arg ops/bogus-arg backups/bogus-arg
ls: cannot access 'bogus-arg': No such file or directory        # backup penuh TIDAK jalan
ls: cannot access 'ops/bogus-arg': No such file or directory
ls: cannot access 'backups/bogus-arg': No such file or directory

$ bash ops/backup.sh restore; echo rc=$?
backup.sh restore: backup_dir tidak valid: '' (butuh dhaheros.db di dalamnya)
rc=1

$ git diff --numstat -- dhaheros/ops/backup.sh
13	0	dhaheros/ops/backup.sh
```
