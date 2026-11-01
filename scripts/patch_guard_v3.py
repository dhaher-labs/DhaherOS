#!/usr/bin/env python3
"""Task 19 sub-run 06:35 — harden pidfile guards (fix reuse-PID 1253).

Atomic replace (os.replace) so RUNNING bash processes keep their old inode
and are never disturbed by in-place edits.
"""
import os

SCRIPTS = "/home/z/my-project/scripts"

KEEPALIVE_OLD = '''# -- single-instance guard: keluar bila daemon lain masih hidup --
if [ -f "$PIDFILE" ]; then
  OLD=$(cat "$PIDFILE" 2>/dev/null || true)
  if [ -n "$OLD" ] && [ "$OLD" != "$$" ] && kill -0 "$OLD" 2>/dev/null; then
    echo "[$(TZ='Asia/Shanghai' date +'%F %T %z')] keepalive DUPlikat ditolak (pid $OLD masih hidup)" >> "$HB"
    exit 0
  fi
fi
echo $$ > "$PIDFILE"'''

KEEPALIVE_NEW = '''# -- single-instance guard v3 (Task 19 sub-run 06:35 11-01, fix reuse-PID 1253):
#    pidfile owner dianggap daemon HIDUP hanya bila cmdline-nya memang
#    ecosystem_keepalive.sh — kill-0 saja BISA tertipu reuse PID (owner =
#    supervisor/proses lain, kasus nyata 06:10-06:25 11-01) -> ambil alih pidfile basi. --
if [ -f "$PIDFILE" ]; then
  OLD=$(cat "$PIDFILE" 2>/dev/null || true)
  OLD_IS_DAEMON=0
  if [ -n "$OLD" ] && [ "$OLD" != "$$" ] && kill -0 "$OLD" 2>/dev/null; then
    if tr '\\0' ' ' < "/proc/$OLD/cmdline" 2>/dev/null | grep -q "ecosystem_keepalive.sh"; then
      OLD_IS_DAEMON=1
    fi
  fi
  if [ "$OLD_IS_DAEMON" = "1" ]; then
    echo "[$(TZ='Asia/Shanghai' date +'%F %T %z')] keepalive DUPlikat ditolak (pid $OLD = daemon keepalive masih hidup)" >> "$HB"
    exit 0
  elif [ -n "$OLD" ] && [ "$OLD" != "$$" ]; then
    echo "[$(TZ='Asia/Shanghai' date +'%F %T %z')] keepalive: pidfile basi (pid $OLD mati/bukan daemon) -> ambil alih" >> "$HB"
  fi
fi
echo $$ > "$PIDFILE"'''

SUP_GUARD_OLD = '''# -- self single-instance guard --
if [ -f "$SPIDFILE" ]; then
  OLD=$(cat "$SPIDFILE" 2>/dev/null || true)
  if [ -n "$OLD" ] && [ "$OLD" != "$$" ] && kill -0 "$OLD" 2>/dev/null; then
    echo "[$(TZ='Asia/Shanghai' date +'%F %T %z')] supervisor DUPlikat ditolak (pid $OLD masih hidup)" >> "$HB"
    exit 0
  fi
fi
echo $$ > "$SPIDFILE"'''

SUP_GUARD_NEW = '''# -- self single-instance guard v3 (Task 19 sub-run 06:35 11-01, fix reuse-PID):
#    owner pidfile = supervisor HIDUP hanya bila cmdline memang
#    ecosystem_supervisor.sh — kill-0 saja tertipu reuse PID -> ambil alih pidfile basi. --
if [ -f "$SPIDFILE" ]; then
  OLD=$(cat "$SPIDFILE" 2>/dev/null || true)
  OLD_IS_SUP=0
  if [ -n "$OLD" ] && [ "$OLD" != "$$" ] && kill -0 "$OLD" 2>/dev/null; then
    if tr '\\0' ' ' < "/proc/$OLD/cmdline" 2>/dev/null | grep -q "ecosystem_supervisor.sh"; then
      OLD_IS_SUP=1
    fi
  fi
  if [ "$OLD_IS_SUP" = "1" ]; then
    echo "[$(TZ='Asia/Shanghai' date +'%F %T %z')] supervisor DUPlikat ditolak (pid $OLD = supervisor masih hidup)" >> "$HB"
    exit 0
  elif [ -n "$OLD" ] && [ "$OLD" != "$$" ]; then
    echo "[$(TZ='Asia/Shanghai' date +'%F %T %z')] supervisor: pidfile basi (pid $OLD mati/bukan supervisor) -> ambil alih" >> "$HB"
  fi
fi
echo $$ > "$SPIDFILE"'''

SUP_LOOP_OLD = '''  # -- (1) keepalive daemon liveness: pidfile kill-0 --
  KPID=$(cat "$KPIDFILE" 2>/dev/null || echo 0)
  if [ -n "$KPID" ] && [ "$KPID" != "0" ] && kill -0 "$KPID" 2>/dev/null; then
    LASTPID="$KPID"
  else'''

SUP_LOOP_NEW = '''  # -- (1) keepalive daemon liveness v3 (Task 19 sub-run 06:35 11-01, fix reuse-PID):
  #    KPID dipercaya hanya bila != $$ DAN cmdline owner = ecosystem_keepalive.sh --
  KPID=$(cat "$KPIDFILE" 2>/dev/null || echo 0)
  KALIVE=0
  if [ -n "$KPID" ] && [ "$KPID" != "0" ] && [ "$KPID" != "$$" ] && kill -0 "$KPID" 2>/dev/null; then
    if tr '\\0' ' ' < "/proc/$KPID/cmdline" 2>/dev/null | grep -q "ecosystem_keepalive.sh"; then
      KALIVE=1
    fi
  fi
  if [ "$KALIVE" = "1" ]; then
    LASTPID="$KPID"
  else'''


def patch(fname, replacements):
    path = os.path.join(SCRIPTS, fname)
    with open(path) as f:
        src = f.read()
    for old, new in replacements:
        if old not in src:
            raise SystemExit(f"FATAL: pattern tidak ditemukan di {fname}:\n{old[:80]}...")
        if src.count(old) != 1:
            raise SystemExit(f"FATAL: pattern tidak unik ({src.count(old)}x) di {fname}")
        src = src.replace(old, new)
    tmp = path + ".tmp"
    with open(tmp, "w") as f:
        f.write(src)
    os.replace(tmp, path)  # atomic: proses jalan tetap di inode lama
    print(f"OK patched {fname}")


for fname in ("ecosystem_supervisor.sh", "ecosystem_supervisor_v2.sh"):
    patch(fname, [(SUP_GUARD_OLD, SUP_GUARD_NEW), (SUP_LOOP_OLD, SUP_LOOP_NEW)])

patch("ecosystem_keepalive.sh", [(KEEPALIVE_OLD, KEEPALIVE_NEW)])
print("ALL PATCHES APPLIED")
