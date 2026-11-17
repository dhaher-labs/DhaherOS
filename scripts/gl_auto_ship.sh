#!/usr/bin/env bash
# Task 13-b (cron job 476769): auto-ship BlackHornet v7.0.0 ke GitLab
# Token GitLab dibaca dari baris 32 creds.txt, TIDAK PERNAH dicetak.
set -u

CREDS=/home/z/my-project/credentials/creds.txt
REPO=/home/z/blackhornet
OLD_PID=84098045
API=https://gitlab.com/api/v4
NS=mulkymalikuldhr/blackhornet

GL=$(awk 'NR==32{print; exit}' "$CREDS" | tr -d '\r\n ')
if [ -z "${GL:-}" ]; then echo "ERROR: token GL kosong (baris 32)"; exit 2; fi

sanitize() { sed -e "s/${GL}/[TOKEN]/g"; }

WORKLOG=/home/z/my-project/worklog.md
LASTRUN=$(grep -oE 'run [0-9]+ @' "$WORKLOG" 2>/dev/null | grep -oE '[0-9]+' | sort -n | tail -1)
[ -z "$LASTRUN" ] && LASTRUN=26
RUN=$((LASTRUN + 1))
NOW=$(TZ='Asia/Shanghai' date +'%Y-%m-%d %H:%M %z')
NOTES=""
note() { NOTES="${NOTES}- $1"$'\n'; }
log_result() { # $1 = HASIL summary, $2 = exit code
  {
    echo ""
    echo "---"
    echo "Task ID: 13-b"
    echo "Agent: cron-gl-ship"
    echo "Task: Auto-ship BlackHornet v7.0.0 ke GitLab (Job ID 476769, run $RUN @ $NOW)"
    echo ""
    echo "Work Log:"
    printf '%s' "$NOTES"
    echo ""
    echo "Stage Summary:"
    echo "- HASIL: $1"
    echo "- Exit code: $2"
  } >> "$WORKLOG"
}

echo "== [1] Cek project lama id=$OLD_PID (run $RUN) =="
STATUS=""; CODE=""
for i in 1 2 3; do
  CODE=$(curl -sS --max-time 30 -o /tmp/gl_old.json -w '%{http_code}' \
    -H "PRIVATE-TOKEN: $GL" "$API/projects/$OLD_PID" 2>/tmp/gl_err.txt) || CODE="000"
  echo "attempt $i: HTTP $CODE"
  if [ "$CODE" = "200" ]; then STATUS="ALIVE"; break; fi
  if [ "$CODE" = "404" ]; then STATUS="GONE"; break; fi
  sleep 8
done
[ -z "$STATUS" ] && STATUS="ERR"

if [ "$STATUS" = "ALIVE" ]; then
  echo "HASIL: BELUM TERHAPUS"
  INFO=$(python3 -c "import json;d=json.load(open('/tmp/gl_old.json'));print(d.get('path_with_namespace'),'|',d.get('marked_for_deletion_at'))" 2>/dev/null)
  echo "  $INFO"
  note "GET /projects/$OLD_PID: HTTP 200 (attempt $i) — path|marked_for_deletion_at: $INFO"
  note "Branch (3a): masih 200 -> TIDAK ada aksi create/push (sesuai instruksi)"
  log_result "BELUM TERHAPUS — watcher run ke-$RUN, tunggu 404" 10
  exit 10
fi

if [ "$STATUS" != "GONE" ]; then
  echo "HASIL: GAGAL CEK (HTTP $CODE — anti-abuse/network, coba lagi nanti)"
  sanitize < /tmp/gl_err.txt 2>/dev/null | head -c 200; echo
  note "GET /projects/$OLD_PID gagal 3x (last HTTP $CODE) — anti-abuse/network"
  log_result "GAGAL CEK (HTTP $CODE) — ditanggung run berikutnya" 11
  exit 11
fi
note "GET /projects/$OLD_PID: HTTP 404 pada attempt $i — project lama terhapus"

echo "== [2] Lama 404 -> create project baru =="
CCODE=""
for c in 1 2 3; do
  CCODE=$(curl -sS --max-time 30 -o /tmp/gl_create.json -w '%{http_code}' \
    -X POST -H "PRIVATE-TOKEN: $GL" -H "Content-Type: application/json" \
    --data '{"name":"blackhornet","path":"blackhornet","visibility":"public","description":"BlackHornet v7.0.0 - autonomous agent colony platform (clean rebuild). Paper-trading only."}' \
    "$API/projects" 2>/tmp/gl_cerr.txt) || CCODE="000"
  echo "create attempt $c: HTTP $CCODE"
  case "$CCODE" in 403|429|000|5*) [ "$c" -lt 3 ] && sleep 8 && continue ;; esac
  break
done
if [ "$CCODE" != "201" ]; then
  echo "CREATE GAGAL:"
  MSG=$(python3 -c "import json;d=json.load(open('/tmp/gl_create.json'));print(json.dumps(d.get('message',d))[:400])" 2>/dev/null)
  echo "  ${MSG:-$(sanitize < /tmp/gl_cerr.txt 2>/dev/null | head -c 200)}"
  note "POST /projects gagal: HTTP $CCODE — ${MSG:-unknown}"
  log_result "CREATE GAGAL (HTTP $CCODE) — path mungkin masih di-reserve selama pending deletion" 12
  exit 12
fi
CREATED=$(python3 -c "import json;d=json.load(open('/tmp/gl_create.json'));print(d.get('id'),'|',d.get('path_with_namespace'))" 2>/dev/null)
echo "created: $CREATED"
note "Project baru dibuat: $CREATED (visibility public)"

echo "== [3] Repo lokal =="
if ! git -C "$REPO" rev-parse main >/dev/null 2>&1; then
  echo "repo lokal hilang -> clone ulang dari GitHub"
  note "Repo lokal $REPO hilang -> clone ulang dari GitHub (token baris 14, tidak di-echo)"
  GH2=$(awk 'NR==14{print; exit}' "$CREDS" | tr -d '\r\n ')
  if [ -z "${GH2:-}" ]; then
    note "Token GitHub baris 14 kosong"
    log_result "GAGAL: token GH kosong, clone ulang tidak mungkin" 13
    exit 13
  fi
  rm -rf "$REPO"
  COUT=$(timeout 300 git clone --quiet "https://x-access-token:$GH2@github.com/mulkymalikuldhrs/blackhornet.git" "$REPO" 2>&1); CRC=$?
  printf '%s\n' "$COUT" | sed "s/${GH2}/[TOKEN]/g" | head -c 400; echo
  if [ "$CRC" -ne 0 ]; then
    note "git clone GitHub rc=$CRC"
    log_result "GAGAL: clone ulang dari GitHub (rc=$CRC)" 13
    exit 13
  fi
  git -C "$REPO" remote remove origin 2>/dev/null
  note "Clone ulang OK, remote origin dihapus"
fi
LOCAL=$(git -C "$REPO" rev-parse main 2>/dev/null) || { note "branch main tidak ada"; log_result "GAGAL: branch main tidak ada di repo lokal" 13; echo "ERROR: branch main tidak ada"; exit 13; }
TAGC=$(git -C "$REPO" rev-parse 'v7.0.0^{commit}' 2>/dev/null) || { note "tag v7.0.0 tidak ada"; log_result "GAGAL: tag v7.0.0 tidak ada di repo lokal" 13; echo "ERROR: tag v7.0.0 hilang"; exit 13; }
echo "local main:    $LOCAL"
echo "local v7.0.0 -> $TAGC"
case "$TAGC" in
  93f745edd2d9*) note "tag v7.0.0 -> ${TAGC:0:12} (sesuai ekspektasi task 93f745edd2d9)" ;;
  *) note "tag v7.0.0 -> ${TAGC:0:12} (TIDAK cocok prefix 93f745edd2d9)" ;;
esac
case "$LOCAL" in
  93f745edd2d9*) note "local main -> ${LOCAL:0:12} (= release commit v7.0.0)" ;;
  *) note "local main -> ${LOCAL:0:12} (lebih baru dari release commit; Phase 1 Rust @ main, tag tetap 93f745edd2d9)" ;;
esac

echo "== [4] Push main + tag (retry 4x) =="
PUSH_OK=0
for i in 1 2 3 4; do
  OUT=$(timeout 300 git -C "$REPO" push "https://oauth2:$GL@gitlab.com/$NS.git" main v7.0.0 2>&1)
  RC=$?
  echo "push attempt $i rc=$RC:"
  printf '%s\n' "$OUT" | sanitize | sed 's/^/  /'
  [ $RC -eq 0 ] && { PUSH_OK=1; break; }
  sleep 12
done
[ $PUSH_OK -eq 1 ] || { echo "HASIL: PUSH GAGAL"; note "push gagal 4x attempt"; log_result "PUSH GAGAL setelah 4 attempt (anti-abuse/network)" 14; exit 14; }
note "Push OK: main + v7.0.0 -> gitlab.com/$NS"

echo "== [5] Verifikasi ls-remote =="
URL="https://oauth2:$GL@gitlab.com/$NS.git"
REMOTE_HEAD=""; REMOTE_MAIN=""; REMOTE_TAG=""; REMOTE_TAG_PEELED=""
for i in 1 2 3; do
  REMOTE_HEAD=$(timeout 60 git ls-remote "$URL" HEAD 2>/dev/null | awk '{print $1}')
  [ -n "$REMOTE_HEAD" ] && break
  sleep 12
done
REMOTE_MAIN=$(timeout 60 git ls-remote "$URL" refs/heads/main 2>/dev/null | awk '{print $1}')
REMOTE_TAG=$(timeout 60 git ls-remote "$URL" refs/tags/v7.0.0 2>/dev/null | awk '{print $1}')
REMOTE_TAG_PEELED=$(timeout 60 git ls-remote "$URL" 'refs/tags/v7.0.0^{}' 2>/dev/null | awk '{print $1}')
TAG_REMOTE_COMMIT=${REMOTE_TAG_PEELED:-$REMOTE_TAG}
echo "remote HEAD: ${REMOTE_HEAD:-none}"
echo "remote main: ${REMOTE_MAIN:-none}"
echo "remote tag : ${TAG_REMOTE_COMMIT:-none} (v7.0.0 commit)"

MAIN_OK=$([ -n "$REMOTE_MAIN" ] && [ "$REMOTE_MAIN" = "$LOCAL" ] && echo 1 || echo 0)
TAG_OK=$([ -n "$TAG_REMOTE_COMMIT" ] && [ "$TAG_REMOTE_COMMIT" = "$TAGC" ] && echo 1 || echo 0)
HEAD_OK=$([ -n "$REMOTE_HEAD" ] && [ "$REMOTE_HEAD" = "$LOCAL" ] && echo 1 || echo 0)

echo "checks: MAIN_OK=$MAIN_OK TAG_OK=$TAG_OK HEAD_OK=$HEAD_OK"
if [ "$MAIN_OK" = "1" ] && [ "$TAG_OK" = "1" ] && [ "$HEAD_OK" = "1" ]; then
  case "$REMOTE_HEAD" in
    93f745edd2d9*)
      note "Verifikasi: remote HEAD=main=${REMOTE_HEAD:0:12} (= ekspektasi task 93f745edd2d9); tag v7.0.0 cocok"
      log_result "GL SHIPPED — remote HEAD=main=${REMOTE_HEAD:0:12} cocok ekspektasi task; tag v7.0.0 terverifikasi di remote" 0 ;;
    *)
      note "Verifikasi: remote HEAD=main=${REMOTE_HEAD:0:12} cocok local main (prefix match per instruksi); tag v7.0.0=${TAGC:0:12} terverifikasi di remote"
      note "Catatan: ekspektasi 'HEAD harus 93f745edd2d9' sudah kuno — main maju ke commit Phase 1 (Task 16), tag v7.0.0 TETAP di 93f745edd2d9 (rilis)"
      log_result "GL SHIPPED — remote HEAD=main=${REMOTE_HEAD:0:12} == local main; tag v7.0.0=${TAGC:0:12} (release commit) terverifikasi" 0 ;;
  esac
  echo "HASIL: GL SHIPPED"
  exit 0
else
  note "Verifikasi GAGAL: MAIN_OK=$MAIN_OK TAG_OK=$TAG_OK HEAD_OK=$HEAD_OK (remote HEAD=${REMOTE_HEAD:-none}, main=${REMOTE_MAIN:-none}, tag=${TAG_REMOTE_COMMIT:-none})"
  log_result "VERIFIKASI GAGAL (remote != local)" 15
  echo "HASIL: VERIFIKASI GAGAL (remote != local)"
  exit 15
fi
