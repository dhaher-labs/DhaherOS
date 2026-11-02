#!/usr/bin/env bash
# telegram_wire.sh — idempotent Telegram wiring for BlackHornet (Task 19 sub-run)
# Reads bot token from /home/z/my-project/creds.txt (NEVER echoed/printed).
# Discovers chat_id via getUpdates once the user messages @dhaherresearchbot,
# then fills TELEGRAM_CHAT_ID in both gitignored .env files and sends a smoke test.
# Exit 0 always (safe to call from any wake-up run).

CREDS="/home/z/my-project/creds.txt"
ENV_REPO="/home/z/blackhornet/.env"
ENV_CFG="/home/z/blackhornet/config/.env"
LOG="/home/z/my-project/keepalive.log"

TOKEN=$(rg -o 'BLACKHORNET_TELEGRAM_BOT_TOKEN=(\S+)' -r '$1' "$CREDS" 2>/dev/null | head -1)
[ -n "$TOKEN" ] || exit 0
[ -f "$ENV_CFG" ] || exit 0

CUR=$(rg -o '^TELEGRAM_CHAT_ID=(.*)$' -r '$1' "$ENV_CFG" 2>/dev/null | head -1)
if [ -n "$CUR" ]; then
  exit 0  # already wired
fi

CHAT=$(curl -s --max-time 20 "https://api.telegram.org/bot${TOKEN}/getUpdates?limit=10" | python3 -c "
import json,sys
try:
    d=json.load(sys.stdin)
except Exception:
    print(''); raise SystemExit
for u in (d.get('result') or []):
    m=u.get('message') or u.get('edited_message') or u.get('channel_post') or {}
    c=m.get('chat') or {}
    if c.get('id') is not None:
        print(c['id']); break
" 2>/dev/null)

[ -n "$CHAT" ] || exit 0  # no messages yet — user must /start the bot first

umask 077
for f in "$ENV_CFG" "$ENV_REPO"; do
  [ -f "$f" ] || continue
  if rg -q '^TELEGRAM_CHAT_ID=' "$f"; then
    sed -i "s|^TELEGRAM_CHAT_ID=.*|TELEGRAM_CHAT_ID=${CHAT}|" "$f"
  else
    printf 'TELEGRAM_CHAT_ID=%s\n' "$CHAT" >> "$f"
  fi
  chmod 600 "$f"
done

curl -s --max-time 20 -X POST "https://api.telegram.org/bot${TOKEN}/sendMessage" \
  -d chat_id="$CHAT" \
  -d text="BlackHornet Telegram channel connected. Watchdog alerts + channel tool are now wired." >/dev/null 2>&1

echo "[$(date '+%Y-%m-%d %H:%M:%S %z')] telegram wired: chat_id discovered, .env updated, smoke test sent" >> "$LOG"
exit 0
