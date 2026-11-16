#!/usr/bin/env bash
# ops/backup.sh — Fase 10 (task 58-b) — AT-BK-01/02 (plan AT-22: Pemulihan backup terisolasi).
# DA-17 (Deep Audit v1, cron dhos-da17-backup job 533465 — 2026-11-17): BACKUP DURABILITY.
#   (1) Fallback cp_raw DIHAPUS — backup GAGAL KERAS bila VACUUM INTO gagal (torn-copy risk
#       tidak pernah masuk sebagai "backup").
#   (2) Manifest ditambah: db_sha256 (sha256 snapshot), db_bytes, integrity_check (PRAGMA
#       integrity_check snapshot post-backup, mode=ro), source_integrity_check (db live, mode=ro).
#   (3) Restore path: VERIFIKASI sha256 + integrity_check backup SEBELUM swap (salin ke
#       scratch) — manifest hilang / sha mismatch / integrity != ok → gagal keras (fail-closed).
#   (4) Restore TETAP TERISOLASI ke scratch_root (BUKAN overwrite data/ live) — pola AT-BK-02.
#
# Mode:
#   bash ops/backup.sh --help                  → bantuan (exit 0); argumen tak dikenal → usage + exit 2
#   bash ops/backup.sh [dest_dir]              → snapshot data/dhaheros.db + artifacts/ + knowledge/
#                                                ke backups/<ts>/ (atau dest_dir). Snapshot db via
#                                                bun:sqlite "VACUUM INTO" (mtime-safe — TIDAK
#                                                menyentuh db live / wal / shm; aman saat service
#                                                jalan). VACUUM gagal → backup GAGAL (exit 1).
#   bash ops/backup.sh restore <backup_dir> <scratch_root>
#                                              → verifikasi manifest + sha256 + integrity_check,
#                                                lalu restore TERISOLASI ke scratch_root: scratch_root/
#                                                {data,artifacts,knowledge}. Instance control plane
#                                                kedua (port lain, env DHOS_DATA_DIR/…) menjalankan
#                                                db hasil restore (pola nested AT-OS-07).
#
# Output backup dir:
#   backups/<ts>/dhaheros.db      — snapshot konsisten (single file, WAL ikut terkompak)
#   backups/<ts>/artifacts/       — salinan artifacts/<task_id>/*
#   backups/<ts>/knowledge/       — salinan knowledge/proj-*
#   backups/<ts>/manifest.json    — ts, source_db, snapshot_method, db_bytes, db_sha256,
#                                   integrity_check, source_integrity_check, counts
#                                   (tasks/events/knowledge/artifacts), artifact_task_ids —
#                                   dipakai AT-BK-02 utk assert relasional + dipakai restore
#                                   utk verifikasi sebelum swap.
# Exit non-zero bila snapshot/restore/verifikasi gagal.
set -u

ROOT="/home/z/my-project/dhaheros"
DB="$ROOT/data/dhaheros.db"
BK_ROOT="$ROOT/backups"

mkdir -p "$BK_ROOT"

mode="${1:-backup}"

usage() {
  echo "Usage: bash ops/backup.sh [--help | [dest_dir] | restore <backup_dir> <scratch_root>]"
  echo "  --help → bantuan (exit 0) | [dest_dir] → snapshot backup (dest_dir WAJIB path absolut) | restore <bk> <scratch>"
  echo "  DA-17: tanpa fallback cp_raw (VACUUM INTO gagal = backup gagal); manifest dgn sha256+integrity_check;"
  echo "         restore verifikasi sha256+integrity SEBELUM swap; restore selalu terisolasi ke scratch."
}

case "$mode" in
  -h|--help) usage; exit 0 ;;
  restore|backup) ;;
  /*) ;;
  *) echo "backup.sh: argumen bogus: '$mode' (dest_dir harus path absolut; lihat --help)" >&2; usage >&2; exit 2 ;;
esac

# verifier.sh — sha256 + integrity_check satu file db (mode=ro), output "OK:<sha256>" / "BAD:integrity" / "ERR:<alasan>"
verify_db() { # verify_db <db_path>
  DBF="$1" python3 -c 'import sqlite3, os, hashlib
dbf = os.environ["DBF"]
try:
    if not os.path.isfile(dbf) or os.path.getsize(dbf) <= 0:
        print("ERR:db_missing_or_empty"); raise SystemExit
    h = hashlib.sha256()
    with open(dbf, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    c = sqlite3.connect("file:%s?mode=ro" % dbf, uri=True)
    row = c.execute("PRAGMA integrity_check").fetchone()
    c.close()
    res = row[0] if row else "no_row"
    print("OK:%s:%s" % (h.hexdigest(), res) if res == "ok" else "BAD:integrity:%s" % res)
except Exception as ex:
    print("ERR:%s" % ex)'
}

if [ "$mode" = "restore" ]; then
  BK_DIR="${2:-}"
  SCRATCH="${3:-}"
  if [ -z "$BK_DIR" ] || [ -z "$SCRATCH" ] || [ ! -d "$BK_DIR" ] || [ ! -f "$BK_DIR/dhaheros.db" ]; then
    echo "backup.sh restore: backup_dir tidak valid: '$BK_DIR' (butuh dhaheros.db di dalamnya)"
    exit 1
  fi
  if [ ! -f "$BK_DIR/manifest.json" ]; then
    echo "backup.sh restore: manifest.json TIDAK ADA di '$BK_DIR' — tolak (DA-17 fail-closed: backup tanpa manifest tidak terverifikasi)"
    exit 1
  fi
  if [ -e "$SCRATCH" ]; then
    echo "backup.sh restore: scratch_root sudah ada — tolak (restore terisolasi, jangan overwrite): $SCRATCH"
    exit 1
  fi

  # DA-17 (3): verifikasi sha256 + integrity_check backup SEBELUM swap (salin ke scratch).
  MAN_SHA=$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1])).get("db_sha256",""))' "$BK_DIR/manifest.json" 2>/dev/null)
  if [ -z "$MAN_SHA" ]; then
    echo "backup.sh restore: manifest tanpa db_sha256 — tolak (DA-17 fail-closed): $BK_DIR/manifest.json"
    exit 1
  fi
  VOUT="$(verify_db "$BK_DIR/dhaheros.db")"
  VSHA=$(printf '%s' "$VOUT" | cut -d: -f2)
  VINTEG=$(printf '%s' "$VOUT" | cut -d: -f3)
  if [ "$(printf '%s' "$VOUT" | cut -d: -f1)" != "OK" ]; then
    echo "backup.sh restore: verifikasi backup GAGAL ($VOUT) — tolak, tidak ada swap"
    exit 1
  fi
  if [ "$VSHA" != "$MAN_SHA" ]; then
    echo "backup.sh restore: SHA256 MISMATCH — manifest=$MAN_SHA aktual=$VSHA — tolak (backup rusak/tamper), tidak ada swap"
    exit 1
  fi
  echo "backup.sh restore: verifikasi OK — sha256 cocok ($VSHA), integrity_check=$VINTEG → lanjut swap ke scratch"

  mkdir -p "$SCRATCH/data" "$SCRATCH/artifacts" "$SCRATCH/knowledge"
  cp "$BK_DIR/dhaheros.db" "$SCRATCH/data/dhaheros.db"
  [ -d "$BK_DIR/artifacts" ] && cp -a "$BK_DIR/artifacts/." "$SCRATCH/artifacts/" || true
  [ -d "$BK_DIR/knowledge" ] && cp -a "$BK_DIR/knowledge/." "$SCRATCH/knowledge/" || true
  [ -f "$BK_DIR/manifest.json" ] && cp "$BK_DIR/manifest.json" "$SCRATCH/manifest.json" || true
  SIZE=$(stat -c %s "$SCRATCH/data/dhaheros.db" 2>/dev/null || echo 0)
  if [ "$SIZE" -le 0 ]; then
    echo "backup.sh restore: db hasil restore kosong/tidak ada — gagal"
    exit 1
  fi
  echo "backup.sh restore: OK — $BK_DIR → $SCRATCH (db=$SIZE bytes sha=$VSHA integrity=$VINTEG; live data/ TIDAK disentuh)"
  exit 0
fi

# ---------- mode backup ----------
TS=$(date -u +%Y%m%dT%H%M%SZ)
DEST="${1:-$BK_ROOT/$TS}"
mkdir -p "$DEST"

# 1) db snapshot mtime-safe via bun:sqlite VACUUM INTO (sqlite3 CLI mungkin tak ada).
#    DA-17 (1): TANPA fallback cp_raw — VACUUM INTO gagal → backup GAGAL KERAS (torn-copy
#    tidak pernah lolos sbg backup; snapshot parsial lebih bahaya daripada tanpa backup).
DB_OUT="$DEST/dhaheros.db"
rm -f "$DB_OUT"
SNAP_METHOD="vacuum_into"
if ! DHOS_DB_SRC="$DB" DHOS_DB_DST="$DB_OUT" bun -e '
const { Database } = require("bun:sqlite");
const s = new Database(process.env.DHOS_DB_SRC);
s.exec("VACUUM INTO ?1", [process.env.DHOS_DB_DST]);
s.close();
' >/dev/null 2>&1 || [ ! -f "$DB_OUT" ] || [ "$(stat -c %s "$DB_OUT" 2>/dev/null || echo 0)" -le 0 ]; then
  echo "backup: GAGAL KERAS — VACUUM INTO gagal (tanpa fallback sejak DA-17; db live tidak disentuh, tidak ada snapshot parsial): $DEST"
  rm -f "$DB_OUT"
  exit 1
fi

# 2) DA-17 (2): sha256 + PRAGMA integrity_check snapshot post-backup (+ integritas sumber,
#    keduanya mode=ro — tidak menulis ke file mana pun).
VOUT="$(verify_db "$DB_OUT")"
if [ "$(printf '%s' "$VOUT" | cut -d: -f1)" != "OK" ]; then
  echo "backup: GAGAL KERAS — snapshot gagal verifikasi post-backup ($VOUT) — hapus snapshot parsial"
  rm -f "$DB_OUT"
  exit 1
fi
DB_SHA=$(printf '%s' "$VOUT" | cut -d: -f2)
DB_INTEG=$(printf '%s' "$VOUT" | cut -d: -f3)
SRC_INTEG=$(verify_db "$DB" | cut -d: -f3)
if [ -z "$SRC_INTEG" ] || [ "$SRC_INTEG" != "ok" ]; then
  echo "backup: GAGAL KERAS — db LIVE integritas bermasalah ($SRC_INTEG) — jangan backup db rusak; periksa dulu"
  rm -f "$DB_OUT"
  exit 1
fi

# 3) artifacts + knowledge (salinan penuh; deny jika sumber hilang → backup gagal).
if [ -d "$ROOT/artifacts" ]; then
  cp -a "$ROOT/artifacts/." "$DEST/artifacts/" || { echo "backup: gagal copy artifacts"; exit 1; }
else
  mkdir -p "$DEST/artifacts"
fi
if [ -d "$ROOT/knowledge" ]; then
  cp -a "$ROOT/knowledge/." "$DEST/knowledge/" || { echo "backup: gagal copy knowledge"; exit 1; }
else
  mkdir -p "$DEST/knowledge"
fi

# 4) manifest — hitungan relasional sumber (db live, read-only) + sha256/integrity (DA-17).
DB="$DB" DEST="$DEST" SNAP_METHOD="$SNAP_METHOD" TS="$TS" \
DB_SHA="$DB_SHA" DB_BYTES="$(stat -c %s "$DB_OUT")" DB_INTEG="$DB_INTEG" SRC_INTEG="$SRC_INTEG" \
python3 - <<'PY'
import sqlite3, os, json
db = os.environ["DB"]; dest = os.environ["DEST"]
c = sqlite3.connect(f"file:{db}?mode=ro", uri=True)
counts = {
    "tasks": c.execute("SELECT COUNT(*) FROM tasks").fetchone()[0],
    "events": c.execute("SELECT COUNT(*) FROM events").fetchone()[0],
    "knowledge_sources": c.execute("SELECT COUNT(*) FROM knowledge_sources").fetchone()[0],
    "knowledge_chunks": c.execute("SELECT COUNT(*) FROM knowledge_chunks").fetchone()[0],
    "artifact_task_ids": sorted(r[0] for r in c.execute(
        "SELECT DISTINCT t.id FROM tasks t WHERE EXISTS (SELECT 1 FROM events e WHERE e.task_id = t.id AND e.type='artifacts_written')")),
}
c.close()
manifest = {
    "ts": os.environ["TS"],
    "source_db": db,
    "snapshot_method": os.environ["SNAP_METHOD"],
    "db_bytes": int(os.environ["DB_BYTES"]),
    "db_sha256": os.environ["DB_SHA"],
    "integrity_check": os.environ["DB_INTEG"],
    "source_integrity_check": os.environ["SRC_INTEG"],
    "counts": counts,
}
with open(os.path.join(dest, "manifest.json"), "w") as f:
    json.dump(manifest, f, indent=2)
print(json.dumps(manifest))
PY

DB_SIZE=$(stat -c %s "$DB_OUT" 2>/dev/null || echo 0)
if [ "$DB_SIZE" -le 0 ]; then
  echo "backup: snapshot db kosong — gagal"
  exit 1
fi
echo "backup: OK — $DEST (db=$DB_SIZE bytes, method=$SNAP_METHOD, sha256=$DB_SHA, integrity=$DB_INTEG, artifacts=$(find "$DEST/artifacts" -type f 2>/dev/null | wc -l) files, knowledge=$(find "$DEST/knowledge" -type f 2>/dev/null | wc -l) files)"
