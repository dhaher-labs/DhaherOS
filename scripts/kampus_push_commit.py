#!/usr/bin/env python3
"""Commit 6 file perubahan kampus-katalog ke GitLab via commits API (branch main).
Token dibaca dari creds.txt line 32 via awk — tidak pernah di-print."""
import json, subprocess, sys, pathlib

STAGE = pathlib.Path("/tmp/kampus-push-pack")
REPO = "/home/z/kampus-katalog"
FILES = [
    ("update", "app/page.tsx"),
    ("create", "app/components/ValueProps.tsx"),
    ("update", "app/components/Hero.tsx"),
    ("update", "app/components/ChatPanel.tsx"),
    ("update", "app/components/Navbar.tsx"),
    ("update", "app/layout.tsx"),
]

token = subprocess.run(
    ["awk", "NR==32{print $NF}", "/home/z/my-project/credentials/creds.txt"],
    capture_output=True, text=True, check=True,
).stdout.strip()
if not token:
    sys.exit("token kosong")

actions = []
for act, rel in FILES:
    content = (STAGE / rel).read_text(encoding="utf-8")
    actions.append({"action": act, "file_path": rel, "content": content})

payload = {
    "branch": "main",
    "commit_message": (
        "UX & marketing: chat panel tanpa scroll + tombol WA Faisal melekat di samping widget, "
        "band value props, copy hero lebih menjual, brand universal (kelas karyawan/eksekutif/reguler), "
        "navbar truncate aman mobile"
    ),
    "actions": actions,
}

open("/tmp/commit_payload.json", "w").write(json.dumps(payload))
print(f"payload size: {len(json.dumps(payload))//1024} KB, actions: {len(actions)}")

curl = subprocess.run(
    [
        "curl", "-s", "--max-time", "60",
        "-w", "\n%{http_code}",
        "-H", f"PRIVATE-TOKEN: {token}",
        "-H", "Content-Type: application/json",
        "-X", "POST",
        "--data", "@/tmp/commit_payload.json",
        "https://gitlab.com/api/v4/projects/88601425/repository/commits",
    ],
    capture_output=True, text=True,
)
body, _, code = curl.stdout.rpartition("\n")
print("HTTP", code)
try:
    data = json.loads(body)
    print("commit:", data.get("short_id"), "|", data.get("title", "")[:80])
    print("stats:", data.get("stats"))
except Exception:
    print(body[:400])
