#!/usr/bin/env python3
"""Task 20 sub-run 06:55 11-01 — fix leak wrapper bash pada spawn dev-restart.

Masalah: '( cd "$PROJ" && nohup bun run dev ... & )' meninggalkan subshell bash
yang cmdline-nya TETAP nama skrip (fork tanpa exec) selama proses dev hidup.
Akibat: pgrep -f ecosystem_supervisor.sh / ecosystem_keepalive.sh match proses
palsu -> false-alive utk watchdog & guard (kelas bug reuse-PID 06:25).

Fix: '( cd "$PROJ" && exec setsid nohup bun run dev </dev/null >> log 2>&1 ) &'
  - subshell exec -> setsid -> nohup -> bun: TIDAK ada bash sisa, sesi baru
    (kebal HUP), stdin /dev/null.
Metode: replace atomik os.replace (proses hidup memegang inode lama, aman).
"""
import os, sys

PROJ = "/home/z/my-project"
OLD = '    ( cd "$PROJ" && nohup bun run dev >> "$PROJ/dev.log" 2>&1 & )\n'
NEW = '    ( cd "$PROJ" && exec setsid nohup bun run dev </dev/null >> "$PROJ/dev.log" 2>&1 ) &\n'
FILES = [f"{PROJ}/scripts/ecosystem_supervisor.sh",
         f"{PROJ}/scripts/ecosystem_keepalive.sh"]

for path in FILES:
    with open(path, "r", encoding="utf-8") as f:
        src = f.read()
    n = src.count(OLD)
    if n != 1:
        print(f"ABORT {path}: pattern count={n} (harus 1)"); sys.exit(1)
    dst = src.replace(OLD, NEW)
    tmp = path + ".tmp_patch"
    with open(tmp, "w", encoding="utf-8") as f:
        f.write(dst)
    os.replace(tmp, path)  # atomik
    print(f"PATCHED {path} (replace 1 occurence, atomik)")
print("OK")
