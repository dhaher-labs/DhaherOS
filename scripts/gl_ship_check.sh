#!/usr/bin/env bash
# GL-watcher step 1-2: load GitLab token (line 32 creds.txt, NEVER printed), check old project 84098045 status.
# Output only HTTP code + tiny safe body snippet.
set -u
CREDS=/home/z/my-project/credentials/creds.txt
[ -r "$CREDS" ] || { echo "CREDS_MISSING"; exit 2; }

raw=$(awk 'NR==32' "$CREDS" | tr -d '\r\n')
# if line has a label separator, take last field after ':' or '='
if [[ "$raw" == *[=]* && ${#raw} -gt 60 ]]; then raw="${raw##*=}"; fi
if [[ "$raw" == *[:]* && ${#raw} -gt 60 ]]; then raw="${raw##*:}"; fi
raw=$(printf '%s' "$raw" | tr -d '[:space:]')
GL_TOKEN="$raw"
if [ -z "$GL_TOKEN" ]; then echo "GL_TOKEN_EMPTY"; exit 2; fi
echo "GL_TOKEN_LOADED len=${#GL_TOKEN}"

CODE=""
BODY=/tmp/gl_proj_check.json
for i in 1 2 3; do
  CODE=$(curl -s -o "$BODY" -w "%{http_code}" -H "PRIVATE-TOKEN: $GL_TOKEN" \
    "https://gitlab.com/api/v4/projects/84098045" --max-time 25) || CODE="000"
  echo "attempt $i -> $CODE"
  if [ "$CODE" = "200" ] || [ "$CODE" = "404" ]; then break; fi
  sleep 8
done

echo "FINAL_CODE=$CODE"
case "$CODE" in
  200) echo "BODY_SNIPPET:"; head -c 300 "$BODY"; echo ;;
  404) echo "OLD_PROJECT_GONE" ;;
  *)   echo "BODY_SNIPPET:"; head -c 200 "$BODY"; echo ;;
esac
