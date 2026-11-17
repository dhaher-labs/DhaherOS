#!/usr/bin/env python3
"""Push 7 file perubahan kampus-katalog (periksa ulang 7 poin, 2026-11-08) ke
GitLab main via commits API. Token dibaca dari creds.txt line 32 — tidak pernah di-print."""
import json, subprocess, sys, pathlib

REPO = "/home/z/kampus-katalog"
FILES = [
    ("update", "app/components/Navbar.tsx"),
    ("update", "lib/campus-assets.ts"),
    ("create", "scripts/research/logo-report-3.jsonl"),
    ("create", "scripts/research/photo-report-3.jsonl"),
    ("update", "scripts/research/README.md"),
    ("update", "AGENTS.md"),
    ("update", "memory.md"),
]

token = subprocess.run(
    ["awk", "NR==32{print $NF}", "/home/z/my-project/credentials/creds.txt"],
    capture_output=True, text=True, check=True,
).stdout.strip()
if not token:
    sys.exit("token kosong")

actions = []
for act, rel in FILES:
    content = (pathlib.Path(REPO) / rel).read_text(encoding="utf-8")
    actions.append({"action": act, "file_path": rel, "content": content})

payload = {
    "branch": "main",
    "commit_message": "periksa-ulang 7 poin: manifest aset 67/67 (logo+foto), fix navbar mobile overflow & typo pb, catat laporan riset, perbarui direktif WA + status [skip ci]",
    "actions": actions,
}

import urllib.request
req = urllib.request.Request(
    "https://gitlab.com/api/v4/projects/88601425/repository/commits",
    data=json.dumps(payload).encode(),
    headers={"PRIVATE-TOKEN": token, "Content-Type": "application/json"},
    method="POST",
)
try:
    with urllib.request.urlopen(req, timeout=60) as r:
        out = json.load(r)
        print("COMMIT OK:", out.get("id", "?")[:12], "|", out.get("short_id"), "|", out.get("title", "")[:60])
except urllib.error.HTTPError as e:
    print("HTTP", e.code, e.read().decode()[:300])
    sys.exit(1)
