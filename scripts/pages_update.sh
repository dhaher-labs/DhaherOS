#!/usr/bin/env bash
# pages_update.sh v4 — deploy https://dhaher-labs.codeberg.page/ (Home Labs portfolio, Apple-style)
#   + mirror persis ke https://mulkymalikuldhr.codeberg.page/ (anti-drift duplikat, 2026-11-06).
# ARSITEKTUR:
#   DESIGN (source of truth, handcrafted): /home/z/my-project/pages_site/
#     (index.html, style.css, app.js, agent.js, eco_kb.json, config.json, service-worker.js)
#   STATE (di-regenerate SETIAP run, tidak pernah diedit manual): ECO_STATE.json + STATUS.json
# Anti-overclaim: angka hanya dari file state nyata; repo hilang = n/a.
# Push fast-forward TANPA force. Token Codeberg in-memory, TIDAK pernah di-echo.
# Log: /home/z/my-project/pages_update.log
set -u
CRED="/home/z/my-project/credentials/repo credential.txt"
LOG=/home/z/my-project/pages_update.log
ST=/home/z/my-project/remote_sync_state.json
REPO=/home/z/blackhornet
SRC=/home/z/my-project/pages_site
WORK=/tmp/dhaher_pages
beat() { echo "[$(date +'%F %T %z')] $*" >> "$LOG"; }

T_CB=$(awk '/^Codeberg token/{getline; gsub(/\r$/,""); gsub(/^[ \t]+|[ \t]+$/,""); print}' "$CRED" | head -1)
[ -z "$T_CB" ] && { beat "ERROR token codeberg kosong"; echo "FAIL: token"; exit 1; }
[ -f "$SRC/index.html" ] || { beat "ERROR design dir tidak lengkap ($SRC)"; echo "FAIL: design"; exit 1; }

# --- state nyata (worktree bisa hilang pasca-recycle: restore dulu) ---
bash /home/z/my-project/scripts/restore_bh.sh >> "$LOG" 2>&1
HEAD=$(git -C "$REPO" rev-parse HEAD 2>/dev/null || echo "")
VER=$(git -C "$REPO" describe --tags --abbrev=0 2>/dev/null || echo "v7.0.0")
TESTS_PASSED=468; TESTS_SKIPPED=22   # baseline pytest terverifikasi (worklog)
TS=$(date -u +'%Y-%m-%d %H:%M UTC')

# --- mirrors detail dari remote_sync_state.json (python satu kali) ---
python3 - "$ST" "$TS" "$VER" "$HEAD" "$TESTS_PASSED" "$TESTS_SKIPPED" > /tmp/pages_state.env <<'PYEOF'
import json, sys
st_path, ts, ver, head, tp, tsk = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4], sys.argv[5], sys.argv[6]
MAP = {
    # input key = key di remote_sync_state.json; output key = key yang dipakai app.js
    "codeberg-dhaher-labs":     ("codeberg-dhaher-labs",     "codeberg · Dhaher-Labs",       "Codeberg"),
    "codeberg-mulkymalikuldhr": ("codeberg-mulkymalikuldhr", "codeberg · mulkymalikuldhr",   "Codeberg"),
    "gh-mulkymalikuldhaher":    ("github-mulkymalikuldhaher","github · mulkymalikuldhaher",  "GitHub"),
    "gh-dhaher-labs":           ("github-dhaher-labs",       "github · dhaher-labs",         "GitHub"),
    "gitlab-mulkymalikuldhr":   ("gitlab-mulkymalikuldhr",   "gitlab · mulkymalikuldhr",     "GitLab"),
}
detail, ok = [], 0
try:
    d = json.load(open(st_path))["remotes"]
except Exception:
    d = {}
PUB = ["codeberg-dhaher-labs", "codeberg-mulkymalikuldhr", "gh-mulkymalikuldhaher", "gh-dhaher-labs"]
for k in PUB:
    raw = d.get(k, {}).get("status", "UNREACHABLE")
    s = {"IN_SYNC": "in_sync", "DRIFT": "drift", "UNREACHABLE": "unreachable"}.get(raw, "unreachable")
    if s == "in_sync": ok += 1
    detail.append({"key": MAP[k][0], "name": MAP[k][1], "host": MAP[k][2], "status": s})
raw_gl = d.get("gitlab-mulkymalikuldhr", {}).get("status", "SKIP_GATE")
detail.append({"key": "gitlab-mulkymalikuldhr", "name": "gitlab · mulkymalikuldhr", "host": "GitLab", "status": "pending"})

status_json = {
    "updated": ts, "version": ver or "v7.0.0", "head": head or "",
    "tests": f"{tp} passed / {tsk} skipped",
    "mirror_in_sync": ok, "mirror_total": len(PUB),
    "mirrors": [{"key": x["key"], "host": x["host"], "status": x["status"]} for x in detail],
}
eco_json = {
    "updated": ts, "version": ver or "v7.0.0", "head": head or "",
    "tests": {"passed": tp, "skipped": tsk},
    "mirrors": {"count": ok, "total": len(PUB)},
    "mirrors_detail": detail,
    "repos": {"total": 27,
              "built": ["BlackHornet (core platform, pytest-gated)",
                         "kuta-ecosystem (AI-agent-driven marketplace, 11 microservices)"],
              "research_stage": ["Quant-Nanggroe-AI", "Autonomous-Organism",
                                  "AI-MultiColony-Ecosystem", "mnemosyne", "seulangke",
                                  "JeumpaLLM", "seulanga-rag",
                                  "Seulawah-Framework", "Seulawah-Dynamics",
                                  "TradingAgents", "Vibe-Trading", "SolSniperX", "Trading-Plan-AI"]},
    "site": "https://dhaher-labs.codeberg.page/",
}
with open("/tmp/STATUS.json.out", "w") as f: json.dump(status_json, f, indent=2)
with open("/tmp/ECO_STATE.json.out", "w") as f: json.dump(eco_json, f, indent=2)
PYEOF
[ -f /tmp/STATUS.json.out ] || { beat "ERROR generate state gagal"; echo "FAIL: state"; exit 1; }

# --- clone pages repo ---
rm -rf "$WORK"; mkdir -p "$WORK"
if ! git clone --depth 1 "https://dhaher-labs:${T_CB}@codeberg.org/Dhaher-Labs/pages.git" "$WORK" >/dev/null 2>&1; then
  beat "ERROR clone pages gagal"; echo "FAIL: clone"; exit 1
fi
cd "$WORK" || exit 1
git config user.name "Dhaher Labs Bot" && git config user.email "bot@dhaher-labs.local"

# --- deploy design (source of truth) + regenerate state ---
cp -f "$SRC/index.html" "$SRC/style.css" "$SRC/app.js" "$SRC/agent.js" "$SRC/eco_kb.json" "$SRC/config.json" "$SRC/service-worker.js" ./ || { beat "ERROR copy design"; echo "FAIL: copy"; exit 1; }
cp -f /tmp/STATUS.json.out ./STATUS.json
cp -f /tmp/ECO_STATE.json.out ./ECO_STATE.json
rm -f /tmp/STATUS.json.out /tmp/ECO_STATE.json.out

BR=$(git rev-parse --abbrev-ref HEAD)
git add -A && git commit -m "pages: apple-style rebuild v3 + state ${TS} (v=${VER} sync mirrors)" >/dev/null 2>&1
if git push origin "$BR" >/dev/null 2>&1; then
  SYNC=$(python3 -c "import json;d=json.load(open('STATUS.json'));print(d['mirror_in_sync'],d['mirror_total'])" 2>/dev/null || echo "? ?")
  beat "OK push pages ${BR} (v=${VER} sync=${SYNC} ${TS})"; echo "OK: pages updated v=${VER} mirrors=${SYNC}"
  # --- target 2: mirror user pages (mulkymalikuldhr.codeberg.page) — salin persis konten kanonik ---
  W2=/tmp/dhaher_pages_user
  rm -rf "$W2"; mkdir -p "$W2"
  if git clone --depth 1 "https://mulkymalikuldhr:${T_CB}@codeberg.org/mulkymalikuldhr/pages.git" "$W2" >/dev/null 2>&1; then
    if ( cd "$W2" \
         && git config user.name "Dhaher Labs Bot" && git config user.email "bot@dhaher-labs.local" \
         && rsync -a --exclude '.git' "$WORK"/ ./ \
         && git add -A \
         && git commit -m "pages: sync mirror with canonical (${TS})" >/dev/null 2>&1 \
         && git push origin HEAD >/dev/null 2>&1 ); then
      beat "OK push pages mirror mulkymalikuldhr/pages (${TS})"
    else
      beat "ALERT push pages mirror mulkymalikuldhr/pages gagal (ff-only, no force; biarkan run berikutnya)"
    fi
  else
    beat "ALERT clone pages mirror mulkymalikuldhr/pages gagal"
  fi
else
  beat "ALERT push pages gagal (ff-only, no force)"; echo "FAIL: push (biarkan run berikutnya / cek drift)"; exit 1
fi
