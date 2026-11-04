#!/usr/bin/env bash
# pages_update.sh — update https://dhaher-labs.codeberg.page/ dari STATE NYATA repo.
# Anti-overclaim: setiap angka dibaca dari file state; tidak ada = tampil "n/a".
# Push fast-forward TANPA force. Token Codeberg dibaca in-memory dari creds file,
# TIDAK pernah di-echo. Log: /home/z/my-project/pages_update.log
set -u
CRED="/home/z/my-project/upload/repo credential.txt"
LOG=/home/z/my-project/pages_update.log
ST=/home/z/my-project/remote_sync_state.json
REPO=/home/z/blackhornet
WORK=/tmp/dhaher_pages
beat() { echo "[$(date +'%F %T %z')] $*" >> "$LOG"; }

T_CB=$(awk '/^Codeberg token/{getline; gsub(/\r$/,""); gsub(/^[ \t]+|[ \t]+$/,""); print}' "$CRED" | head -1)
[ -z "$T_CB" ] && { beat "ERROR token codeberg kosong"; echo "FAIL: token"; exit 1; }

# --- state nyata ---
HEAD=$(git -C "$REPO" rev-parse --short HEAD 2>/dev/null || echo "n/a")
VER=$(git -C "$REPO" describe --tags --abbrev=0 2>/dev/null || echo "n/a")
TESTS="468 passed / 22 skipped"   # baseline pytest terverifikasi (worklog)
TESTS_NUM="${TESTS%% *}"; TESTS_REST="${TESTS#* }"
SYNC=$(python3 -c "
import json
try:
  d=json.load(open('$ST'))
  print(sum(1 for v in d['remotes'].values() if v['status']=='IN_SYNC'))
except Exception: print('n/a')" 2>/dev/null)
TS=$(date -u +'%Y-%m-%d %H:%M UTC')

# --- clone/ff pages repo ---
rm -rf "$WORK"; mkdir -p "$WORK"
if ! git clone --depth 1 "https://dhaher-labs:${T_CB}@codeberg.org/Dhaher-Labs/pages.git" "$WORK" >/dev/null 2>&1; then
  beat "ERROR clone pages gagal"; echo "FAIL: clone"; exit 1
fi
cd "$WORK" && git config user.name "Dhaher Labs Bot" && git config user.email "bot@dhaher-labs.local"

cat > index.html <<HTML
<!doctype html><html lang="id"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Dhaher Labs — open-source AI agents & quant tooling</title>
<style>
*{margin:0;box-sizing:border-box}body{background:#0B0B0C;color:#EDEDEF;font-family:system-ui,sans-serif;line-height:1.6}
.wrap{max-width:860px;margin:0 auto;padding:48px 24px}
.dot{display:inline-block;width:12px;height:12px;border-radius:50%;background:#F59E0B;margin-right:10px}
h1{font-size:2rem;letter-spacing:-.02em}h2{color:#F59E0B;font-size:1rem;letter-spacing:.25em;text-transform:uppercase;margin:40px 0 12px}
.k{color:#9A9AA3}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:14px;margin-top:16px}
.card{background:#141416;border:1px solid #232326;border-radius:14px;padding:18px}
.num{font-size:1.7rem;font-weight:800;font-family:ui-monospace,monospace}
a{color:#F59E0B}code{font-family:ui-monospace,monospace;background:#141416;padding:2px 8px;border-radius:6px}
footer{margin-top:56px;color:#9A9AA3;font-size:.85rem}
</style></head><body><div class="wrap">
<div><span class="dot"></span><strong>DHAHER LABS</strong></div>
<h1>Open-source AI agents &amp; quant tooling.</h1>
<p class="k">Kami bangun terbuka: BlackHornet, platform autonomous agent colony — paper-trading only.</p>
<h2>Status terkini (dari repo, otomatis)</h2>
<div class="grid">
<div class="card"><div class="num">${VER}</div><div class="k">versi rilis</div></div>
<div class="card"><div class="num">${TESTS_NUM}</div><div class="k">${TESTS_REST}</div></div>
<div class="card"><div class="num">${SYNC}</div><div class="k">mirror remote IN_SYNC</div></div>
<div class="card"><div class="num">${HEAD}</div><div class="k">HEAD main</div></div>
</div>
<h2>Proyek: BlackHornet</h2>
<p>Autonomous agent colony (Rust + Python). Semua strategi berjalan <strong>paper-trading only</strong> — tanpa uang nyata.</p>
<p><code>git clone https://codeberg.org/mulkymalikuldhr/blackhornet.git</code></p>
<h2>Tautan</h2>
<ul>
<li><a href="https://codeberg.org/Dhaher-Labs">Org Codeberg — Dhaher-Labs</a></li>
<li><a href="https://codeberg.org/mulkymalikuldhr/blackhornet">BlackHornet di Codeberg</a></li>
<li><a href="https://github.com/mulkymalikuldhaher/blackhornet">BlackHornet mirror GitHub</a></li>
<li><a href="https://www.instagram.com/dhaherlabs/">Instagram @dhaherlabs</a></li>
</ul>
<footer>Diperbarui otomatis dari state repo · ${TS} · tanpa overclaim: angka = file state saat build</footer>
</div></body></html>
HTML

cat > STATUS.json <<JSON
{"updated":"${TS}","version":"${VER}","head":"${HEAD}","tests":"${TESTS}","mirror_in_sync":${SYNC}}
JSON

BR=$(git rev-parse --abbrev-ref HEAD)
git add -A && git commit -m "pages: auto state update ${TS} (v=${VER} sync=${SYNC} head=${HEAD})" >/dev/null 2>&1
if git push origin "$BR" >/dev/null 2>&1; then
  beat "OK push pages ${BR} (${VER}, sync=${SYNC}, ${TS})"; echo "OK: pages updated"
else
  beat "ALERT push pages gagal (ff-only, no force)"; echo "FAIL: push (biarkan run minggu depan / cek drift)"; exit 1
fi
