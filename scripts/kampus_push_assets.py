#!/usr/bin/env python3
"""Push file aset baru (logo/foto hasil riset) ke GitLab main via commits API.
Binary dikirim base64, dibatch beberapa commit agar aman."""
import base64, json, pathlib, subprocess, sys

TSV = pathlib.Path("/tmp/riset/harvest.tsv")
MY_PUBLIC = pathlib.Path("/home/z/my-project/public")
REPO_ROOT = "/home/z/kampus-katalog"
PROJECT = "88601425"
BATCH = 8

token = subprocess.run(["awk", "NR==32{print $NF}", "/home/z/my-project/credentials/creds.txt"],
                       capture_output=True, text=True, check=True).stdout.strip()
if not token:
    sys.exit("token kosong")

rows = []
for ln in TSV.read_text().strip().split("\n")[1:]:
    cols = ln.split("\t")
    if len(cols) < 7:
        continue
    cid, ctype, file = cols[0], cols[1], cols[2]
    local = MY_PUBLIC / file.lstrip("/")
    if not local.exists():
        print(f"skip {cid}/{ctype}: file lokal hilang")
        continue
    repo_path = f"public/assets/{'logos' if ctype == 'logo' else 'campus'}/{local.name}"
    rows.append((local, repo_path, f"{ctype}-{cid}"))

print(f"total file aset: {len(rows)}")

def post_commit(actions, msg):
    payload = json.dumps({"branch": "main", "commit_message": msg, "actions": actions})
    open("/tmp/asset_payload.json", "w").write(payload)
    r = subprocess.run([
        "curl", "-s", "--max-time", "120", "-w", "\n%{http_code}",
        "-H", f"PRIVATE-TOKEN: {token}", "-H", "Content-Type: application/json",
        "-X", "POST", "--data", "@/tmp/asset_payload.json",
        f"https://gitlab.com/api/v4/projects/{PROJECT}/repository/commits",
    ], capture_output=True, text=True)
    body, _, code = r.stdout.rpartition("\n")
    try:
        d = json.loads(body)
        return code, d.get("short_id", d.get("message", body[:200]))
    except Exception:
        return code, body[:200]

for i in range(0, len(rows), BATCH):
    batch = rows[i:i + BATCH]
    actions = []
    for local, repo_path, label in batch:
        b64 = base64.b64encode(local.read_bytes()).decode()
        actions.append({"action": "create", "file_path": repo_path,
                        "encoding": "base64", "content": b64})
    code, info = post_commit(actions, f"Riset aset kampus: {', '.join(l for _, _, l in batch)}")
    print(f"batch {i//BATCH + 1}: HTTP {code} -> {info}")
    if code != "201":
        # coba sebagai update (kalau file sudah ada)
        actions = [{**a, "action": "update"} for a in actions]
        code2, info2 = post_commit(actions, f"Update aset kampus (retry): {', '.join(l for _, _, l in batch)}")
        print(f"  retry update: HTTP {code2} -> {info2}")
    subprocess.run(["sleep", "8"])
print("ASSET PUSH DONE")
