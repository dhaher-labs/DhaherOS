#!/usr/bin/env bash
# Task 13-b (cron job 476769): auto-ship BlackHornet v7.0.0 ke GitLab
# Token GitLab dibaca dari baris 32 creds.txt, TIDAK PERNAH dicetak.
set -u

CREDS=/home/z/my-project/upload/creds.txt
REPO=/home/z/blackhornet
OLD_PID=84098045
API=https://gitlab.com/api/v4
NS=mulkymalikuldhr/blackhornet

GL=$(awk 'NR==32{print; exit}' "$CREDS" | tr -d '\r\n ')
if [ -z "${GL:-}" ]; then echo "ERROR: token GL kosong (baris 32)"; exit 2; fi

sanitize() { sed -e "s/${GL}/[TOKEN]/g"; }

echo "== [1] Cek project lama id=$OLD_PID =="
STATUS=""; CODE=""
for i in 1 2 3; do
  CODE=$(curl -sS -o /tmp/gl_old.json -w '%{http_code}' \
    -H "PRIVATE-TOKEN: $GL" "$API/projects/$OLD_PID" 2>/tmp/gl_err.txt) || CODE="000"
  echo "attempt $i: HTTP $CODE"
  if [ "$CODE" = "200" ]; then STATUS="ALIVE"; break; fi
  if [ "$CODE" = "404" ]; then STATUS="GONE"; break; fi
  sleep 8
done
[ -z "$STATUS" ] && STATUS="ERR"

if [ "$STATUS" = "ALIVE" ]; then
  echo "HASIL: BELUM TERHAPUS"
  python3 - <<'PY'
import json
try:
    d = json.load(open('/tmp/gl_old.json'))
    print("  path:", d.get('path_with_namespace'))
    print("  marked_for_deletion_at:", d.get('marked_for_deletion_at'))
except Exception as e:
    print("  (parse err:", e, ")")
PY
  exit 10
fi

if [ "$STATUS" != "GONE" ]; then
  echo "HASIL: GAGAL CEK (HTTP $CODE — anti-abuse/network, coba lagi nanti)"
  sanitize < /tmp/gl_err.txt 2>/dev/null | head -c 200; echo
  exit 11
fi

echo "== [2] Lama 404 -> create project baru =="
CCODE=$(curl -sS -o /tmp/gl_create.json -w '%{http_code}' \
  -X POST -H "PRIVATE-TOKEN: $GL" -H "Content-Type: application/json" \
  --data '{"name":"blackhornet","path":"blackhornet","visibility":"public","description":"BlackHornet v7.0.0 - autonomous agent colony platform (clean rebuild). Paper-trading only."}' \
  "$API/projects")
echo "create: HTTP $CCODE"
if [ "$CCODE" != "201" ]; then
  echo "CREATE GAGAL:"
  python3 -c "import json;d=json.load(open('/tmp/gl_create.json'));print(json.dumps(d.get('message',d))[:400])" 2>/dev/null || sanitize < /tmp/gl_create.json | head -c 300
  echo
  exit 12
fi
python3 -c "import json;d=json.load(open('/tmp/gl_create.json'));print('created id:',d.get('id'),'|',d.get('path_with_namespace'))"

echo "== [3] Repo lokal =="
LOCAL=$(git -C "$REPO" rev-parse main 2>/dev/null) || { echo "ERROR: repo lokal hilang"; exit 13; }
TAGC=$(git -C "$REPO" rev-parse v7.0.0^{commit} 2>/dev/null) || { echo "ERROR: tag v7.0.0 hilang"; exit 13; }
echo "local main:    $LOCAL"
echo "local v7.0.0 -> $TAGC"

echo "== [4] Push main + tag (retry 4x) =="
PUSH_OK=0
for i in 1 2 3 4; do
  OUT=$(git -C "$REPO" push "https://oauth2:$GL@gitlab.com/$NS.git" main v7.0.0 2>&1)
  RC=$?
  echo "push attempt $i rc=$RC:"
  printf '%s\n' "$OUT" | sanitize | sed 's/^/  /'
  [ $RC -eq 0 ] && { PUSH_OK=1; break; }
  sleep 12
done
[ $PUSH_OK -eq 1 ] || { echo "HASIL: PUSH GAGAL"; exit 14; }

echo "== [5] Verifikasi ls-remote =="
REMOTE_MAIN=""; REMOTE_TAG=""; REMOTE_HEAD=""
for i in 1 2 3; do
  REMOTE_HEAD=$(git ls-remote "https://oauth2:$GL@gitlab.com/$NS.git" HEAD 2>/dev/null | awk '{print $1}')
  [ -n "$REMOTE_HEAD" ] && break
  sleep 12
done
REMOTE_MAIN=$(git ls-remote "https://oauth2:$GL@gitlab.com/$NS.git" refs/heads/main 2>/dev/null | awk '{print $1}')
REMOTE_TAG=$(git ls-remote "https://oauth2:$GL@gitlab.com/$NS.git" refs/tags/v7.0.0 2>/dev/null | awk '{print $1}')
echo "remote HEAD: ${REMOTE_HEAD:-none}"
echo "remote main: ${REMOTE_MAIN:-none}"
echo "remote tag : ${REMOTE_TAG:-none} (v7.0.0 commit)"

if [ -n "$REMOTE_MAIN" ] && [ "$REMOTE_MAIN" = "$LOCAL" ] && [ "$REMOTE_TAG" = "$TAGC" ]; then
  echo "HASIL: GL SHIPPED"
  exit 0
else
  echo "HASIL: VERIFIKASI GAGAL (remote != local)"
  exit 15
fi
