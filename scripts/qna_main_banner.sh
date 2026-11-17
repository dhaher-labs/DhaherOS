#!/usr/bin/env bash
# qna_main_banner.sh — add honest banner to QNA branch `main` README (the hyped one).
# Default branch `master` is already honest — untouched. Codeberg source, token in-memory.
set -u
tok() { awk -v n="$1" 'NR==n{print; exit}' /home/z/my-project/credentials/creds.txt | tr -d '\r\n '; }
CB=$(tok 42)
R=/tmp/qna_repo
cd "$R" || exit 1
git fetch -q origin main || { echo "FETCH FAIL"; exit 1; }
git checkout -q -B mainwork FETCH_HEAD || exit 1

python3 - <<'PYEOF'
import re
p = "README.md"
lines = open(p, encoding="utf-8").read().splitlines(keepends=True)
banner = (
"> **Status (2026-11-06): early research — paper-simulated only.**\n"
"> Quant Nanggroe AI is a research-stage experiment: a deep quant engine with an 11-agent\n"
"> LangGraph council and a large simulated test suite. It is **not** an institutional-grade\n"
"> system, **not** a \"living financial organism\", and has **no broker connectivity** —\n"
"> every strategy runs paper-simulated (the default branch documents the closed trading\n"
"> permission gate). Nothing here is financial advice. The promotional tone below predates\n"
"> the lab's honesty pass and will be rewritten.\n\n"
)
out, ins = [], False
for ln in lines:
    out.append(ln)
    if not ins and re.match(r"^# Quant Nanggroe AI", ln):
        out.append(banner); ins = True
assert ins, "anchor not found"
open(p, "w", encoding="utf-8").write("".join(out))
print("banner inserted")
PYEOF

git add README.md
git -c user.name="Dhaher Labs Bot" -c user.email="bot@dhaher-labs.local" \
  commit -q -m "docs(main): prepend honest research-stage status banner (portfolio consistency pass)" \
  && echo "COMMIT OK"
git push -q origin HEAD:main 2>/tmp/qna_push_err && echo "PUSH OK -> origin/main" || { echo "PUSH FAIL: $(head -c 150 /tmp/qna_push_err)"; exit 1; }
cd / && rm -rf "$R"
echo done
