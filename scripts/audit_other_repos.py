#!/usr/bin/env python3
"""audit_other_repos.py — bounded README consistency audit (user order 2026-11-06).
Fetches README.md / README_id.md of the repos featured on the portfolio from
public Codeberg raw URLs. Read-only GETs, sequential, no tokens.
Reports: version claims, flagship overclaims, live-trading promises, old-branding.
"""
import json
import re
import time
import urllib.request

UA = {"User-Agent": "Mozilla/5.0 pages-consistency-audit"}
BASES = [
    "https://codeberg.org/Dhaher-Labs/kuta-ecosystem/raw/branch/main/README.md",
    "https://codeberg.org/Dhaher-Labs/Quant-Nanggroe-AI/raw/branch/main/README.md",
    "https://codeberg.org/Dhaher-Labs/JeumpaLLM/raw/branch/main/README.md",
    "https://codeberg.org/Dhaher-Labs/seulanga-rag/raw/branch/main/README.md",
    "https://codeberg.org/mulkymalikuldhr/Trading-Plan-AI/raw/branch/main/README.md",
    "https://raw.githubusercontent.com/mulkymalikuldhaher/mulkymalikuldhaher/main/README.md",
]
CHECKS = {
    "flagship": re.compile(r"flagship|unggulan utama", re.I),
    "live_trading_promise": re.compile(r"live trading|real money|real broker", re.I),
    "version_4x": re.compile(r"(versi|version|版本)[^\n]{0,14}(4\.0|v4)\b", re.I),
    "hermes_fork_claim": re.compile(r"NousResearch/Hermes", re.I),
    "agcagi_claim": re.compile(r"\bAGI\b", re.I),
    "kuta_marketplace": re.compile(r"AI-agent-driven marketplace|agent[- ]driven marketplace", re.I),
    "kuta_quant": re.compile(r"kuta[^.\n]{0,60}(quant|trading platform|trading engine)", re.I),
    "paper_only": re.compile(r"paper[- ](trading|only)", re.I),
}


def fetch(url):
    req = urllib.request.Request(url, headers=UA)
    try:
        with urllib.request.urlopen(req, timeout=25) as r:
            return r.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        return None if e.code == 404 else f"__ERR_{e.code}"
    except Exception as e:  # noqa: BLE001
        return f"__ERR_{str(e)[:40]}"


def main():
    out = []
    for url in BASES:
        text = fetch(url)
        time.sleep(1.5)
        item = {"url": url.rsplit("/", 2)[-2] + "/" + url.rsplit("/", 1)[-1], "repo": url.split("/")[4]}
        if text is None:
            item["status"] = "404 (no such file)"
        elif text.startswith("__ERR"):
            item["status"] = text
        else:
            item["status"] = f"200 ({len(text)} chars)"
            item["checks"] = {k: bool(v.search(text)) for k, v in CHECKS.items()}
            m = re.search(r"^\s*>?\s*.{0,160}$", text, re.M)
            firsts = [ln.strip("#*`> ").strip() for ln in text.splitlines() if ln.strip()][:3]
            item["head"] = " | ".join(f[:90] for f in firsts)
        out.append(item)
        print(json.dumps(item, ensure_ascii=False))
    print(json.dumps({"summary": out}, ensure_ascii=False)[:1])  # keep stdout readable


if __name__ == "__main__":
    main()
