#!/usr/bin/env python3
"""Targeted refresh: re-fetch head SHA for member copies of specific groups only, update inventory.json."""
import json, time, sys, urllib.request, urllib.error, urllib.parse

CREDS = "/home/z/my-project/upload/creds.txt"
INV = "/home/z/my-project/sync/inventory.json"
GROUPS = sys.argv[1].split(",")

def cred_line(n):
    with open(CREDS) as f:
        for i, l in enumerate(f, 1):
            if i == n:
                return l.strip()
    raise RuntimeError("cred missing")

GH1, GH2, GH3, GL, CB = cred_line(7), cred_line(14), cred_line(20), cred_line(32), cred_line(42)

def api_json(url, auth_header):
    req = urllib.request.Request(url, headers={"User-Agent": "dhaher-sync/1.0", "Accept": "application/json", **auth_header})
    try:
        with urllib.request.urlopen(req, timeout=40) as resp:
            return json.load(resp), None
    except urllib.error.HTTPError as e:
        return None, f"HTTP {e.code}"
    except Exception as e:
        return None, str(e)[:80]

def head_sha(ent):
    p, br = ent["platform"], ent.get("default_branch")
    if not br:
        return None, None, "no-branch"
    if p == "github":
        tok = GH1 if ent["full"].startswith("dhaher-labs/") else GH2
        if ent["full"].startswith("mulkymalikuldhaher/"):
            tok = GH3
        d, err = api_json(f"https://api.github.com/repos/{ent['full']}/commits/{br}", {"Authorization": f"Bearer {tok}"})
        return (d.get("sha", "")[:12] if d else None), (d.get("commit", {}).get("committer", {}).get("date") if d else None), err
    if p == "gitlab":
        path = urllib.parse.quote(ent["full"], safe="")
        d, err = api_json(f"https://gitlab.com/api/v4/projects/{path}/repository/commits/{urllib.parse.quote(br, safe='')}", {"PRIVATE-TOKEN": GL})
        return (d.get("id", "")[:12] if d else None), (d.get("committed_date") if d else None), err
    if p == "codeberg":
        d, err = api_json(f"https://codeberg.org/api/v1/repos/{ent['full']}/branches/{urllib.parse.quote(br, safe='')}", {"Authorization": f"token {CB}"})
        c = (d or {}).get("commit", {}) if d else {}
        return (c.get("id", "")[:12] if d else None), (c.get("timestamp") if d else None), err
    return None, None, "unknown"

entries = json.load(open(INV))
updated = 0
for e in entries:
    key = e["full"].split("/")[-1].lower()
    if key not in GROUPS:
        continue
    sha, date, err = head_sha(e)
    if sha:
        if e["sha"] != sha or e.get("date") != date:
            updated += 1
        e["sha"], e["date"] = sha, date
        e.pop("err", None)
    else:
        e["err"] = f"head:{err}"
    print(f"  {e['platform']:<9} {e['full']:<45} {e['sha']} {e['date'] or ''} {err or ''}", flush=True)
    time.sleep(2.0 if e["platform"] == "gitlab" else 0.3)

json.dump(entries, open(INV, "w"), indent=1)
print(f"updated {updated} entries")
