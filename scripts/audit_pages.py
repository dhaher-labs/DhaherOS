#!/usr/bin/env python3
"""audit_pages.py — discover duplicate portfolio pages across hosts (user order 2026-11-06).
Fetches candidate Pages URLs, fingerprints each (size, sha256, key markers), compares
with the corrected Codeberg page (source of truth = /home/z/my-project/pages_site).
Read-only: HTTP GET only, no tokens, no retries beyond one.
"""
import hashlib
import json
import re
import urllib.request

UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) pages-consistency-audit"}
CANDIDATES = [
    # Codeberg (source of truth live)
    "https://dhaher-labs.codeberg.page/",
    # GitHub org pages
    "https://dhaher-labs.github.io/",
    # GitHub user pages
    "https://mulkymalikuldhaher.github.io/",
    "https://mulkymalikuldhaher.github.io/blackhornet/",
    "https://mulkymalikuldhaher.github.io/kuta-ecosystem/",
    "https://mulkymalikuldhaher.github.io/quant-nanggroe-ai/",
]
MARKERS = {
    "flagship_claim": re.compile(r"flagship", re.I),
    "kuta_as_marketplace": re.compile(r"AI-agent-driven marketplace", re.I),
    "kuta_as_quant": re.compile(r"kuta[^<]{0,80}(quant|trading)|quant[^<]{0,40}kuta", re.I),
    "dhaher1_agent": re.compile(r"DHAHER-1", re.I),
    "apple_style_nav": re.compile(r"nav-links|frosted|skip-link", re.I),
    "hero_old_style": re.compile(r"BlackHornet.*(uterus|flagship)|colony platform", re.I),
    "amber_accent": re.compile(r"#F59E0B|amber", re.I),
}


def fetch(url):
    req = urllib.request.Request(url, headers=UA)
    try:
        with urllib.request.urlopen(req, timeout=25) as r:
            body = r.read()
            final = r.geturl()
            code = r.status
    except urllib.error.HTTPError as e:
        return {"url": url, "http": e.code, "error": "HTTPError"}
    except Exception as e:  # noqa: BLE001
        return {"url": url, "http": None, "error": str(e)[:80]}
    text = body.decode("utf-8", "replace")
    return {
        "url": url,
        "http": code,
        "final_url": final,
        "bytes": len(body),
        "sha256": hashlib.sha256(body).hexdigest()[:12],
        "title": (re.search(r"<title>(.*?)</title>", text, re.S) or [None, ""])[1].strip()[:80],
        "markers": {k: bool(v.search(text)) for k, v in MARKERS.items()},
        "text_head": re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", text))[:220],
    }


def main():
    results = [fetch(u) for u in CANDIDATES]
    # local source of truth fingerprint for reference
    try:
        local = open("/home/z/my-project/pages_site/index.html", "rb").read()
        ref = {"url": "local:pages_site/index.html", "bytes": len(local),
               "sha256": hashlib.sha256(local).hexdigest()[:12]}
    except Exception:  # noqa: BLE001
        ref = {"url": "local:pages_site/index.html", "missing": True}
    print(json.dumps({"reference_local": ref, "pages": results}, indent=1))


if __name__ == "__main__":
    main()
