#!/usr/bin/env bash
# honest_banners.sh — user order 2026-11-06 consistency pass:
# prepend honest research-stage banners to Quant-Nanggroe-AI and JeumpaLLM READMEs
# (both currently overclaim vs the portfolio's honest framing).
# Codeberg = source of truth. Tokens in-memory, never echoed. No force.
set -u
tok() { awk -v n="$1" 'NR==n{print; exit}' /home/z/my-project/credentials/creds.txt | tr -d '\r\n '; }
CB=$(tok 42)

fix_readme() { # $1 file  $2 anchor-regexp  $3 banner-file
  python3 - "$1" "$2" "$3" <<'PYEOF'
import re, sys
path, anchor, banner = sys.argv[1], sys.argv[2], sys.argv[3]
lines = open(path, encoding="utf-8").read().splitlines(keepends=True)
out, inserted = [], False
for ln in lines:
    out.append(ln)
    if not inserted and re.match(anchor, ln):
        out.append(open(banner, encoding="utf-8").read())
        inserted = True
if not inserted:
    sys.exit(f"anchor not found in {path}")
open(path, "w", encoding="utf-8").write("".join(out))
print(f"banner inserted into {path}")
PYEOF
}

run_one() { # $1 repo  $2 workdir  $3 anchor  $4 bannerfile
  rm -rf "$2"
  if ! git clone -q --depth 1 "https://mulkymalikuldhr:${CB}@codeberg.org/Dhaher-Labs/$1.git" "$2" 2>/tmp/clone_err; then
    echo "CLONE FAIL $1"; return 1; fi
  fix_readme "$2/README.md" "$3" "$4" || return 1
  git -C "$2" add README.md
  git -C "$2" -c user.name="Dhaher Labs Bot" -c user.email="bot@dhaher-labs.local" \
    commit -q -m "docs: prepend honest research-stage status banner (portfolio consistency pass)" && echo "COMMIT OK $1"
  if git -C "$2" push -q origin HEAD:main 2>/tmp/push_err; then echo "PUSH OK  $1"
  else echo "PUSH FAIL $1: $(head -c 120 /tmp/push_err)"; return 1; fi
  rm -rf "$2"
}

B1=/tmp/qna_banner.md; B2=/tmp/jeumpa_banner.md
cat > "$B1" <<'EOF'
> **Status (2026-11-06): early research — paper-simulated only.**
> Quant Nanggroe AI is a research-stage experiment: a deep quant engine with an 11-agent LangGraph council and a large simulated test suite. It is **not** an institutional-grade system, **not** a "living financial organism", and has **no broker connectivity** — every strategy runs paper-simulated. Nothing here is financial advice. The promotional tone below predates the lab's honesty pass and will be rewritten.

EOF
cat > "$B2" <<'EOF'
> **Status (2026-11-06): research / in development.**
> JeumpaLLM is an early-stage AI-gateway experiment (round-robin free providers, Acehnese language module). It is **not** a proven production system yet; the "REAL production system" mandate below predates the lab's honesty pass. Expect rough edges, breaking changes, and unfinished parts.

EOF

run_one "Quant-Nanggroe-AI" /tmp/qna_repo '^# Quant Nanggroe AI' "$B1"
run_one "JeumpaLLM"        /tmp/jeu_repo '^# Jeumpa LLM'      "$B2"
rm -f "$B1" "$B2"
echo done
