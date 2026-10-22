#!/usr/bin/env python3
"""Inventory all repos across GitHub/GitLab/Codeberg: head SHA + committer date per default branch.
Tokens are read at runtime from upload/creds.txt (never hardcoded)."""
import json, time, urllib.request, urllib.error, os, sys

CREDS = "/home/z/my-project/upload/creds.txt"
OUT = "/home/z/my-project/sync/inventory.json"

def cred_line(n: int) -> str:
    with open(CREDS) as f:
        for i, l in enumerate(f, 1):
            if i == n:
                return l.strip()
    raise RuntimeError(f"cred line {n} missing")

GH1, GH2, GL, CB = cred_line(7), cred_line(14), cred_line(32), cred_line(42)
GITLAB_UID = 39130491

def req(url: str, auth_header: dict, retries: int = 4):
    """GET JSON with retry/backoff. Returns (data, err)."""
    headers = {"User-Agent": "dhaher-sync/1.0", "Accept": "application/json", **auth_header}
    last = None
    for attempt in range(retries):
        try:
            r = urllib.request.Request(url, headers=headers)
            with urllib.request.urlopen(r, timeout=40) as resp:
                return json.load(resp), None
        except urllib.error.HTTPError as e:
            last = f"HTTP {e.code}"
            if e.code in (403, 429, 500, 502, 504):
                time.sleep(4 + attempt * 4)  # anti-abuse / throttle backoff
                continue
            if e.code == 404:
                return None, "404"
            return None, last
        except Exception as e:
            last = str(e)[:80]
            time.sleep(2 + attempt * 2)
    return None, last

def gh(url: str):
    return req(url, {"Authorization": f"Bearer {GH1}"})

def gh2(url: str):
    return req(url, {"Authorization": f"Bearer {GH2}"})

def gl(url: str):
    return req(url, {"PRIVATE-TOKEN": GL})

def cb(url: str):
    return req(url, {"Authorization": f"token {CB}"})

entries = []

# ---------- GITHUB ----------
def github_side(tokfn, label):
    page = 1
    repos = []
    while True:
        d, err = tokfn(f"https://api.github.com/user/repos?per_page=100&page={page}")
        if err or not d:
            print(f"[GH {label}] list page {page} ERR {err}", flush=True)
            break
        repos += d
        if len(d) < 100:
            break
        page += 1
        time.sleep(0.4)
    for r in repos:
        full = r["full_name"]
        owner = full.split("/")[0]
        branch = r.get("default_branch")
        tokkey = "GH2" if owner == "mulkymalikuldhrs" else "GH1"
        ent = {"platform": "github", "full": full, "default_branch": branch,
               "private": r.get("private", False), "fork": r.get("fork", False),
               "pushed_at": r.get("pushed_at"), "tokkey": tokkey,
               "sha": None, "date": None}
        if branch:
            d, err = (gh2 if tokkey == "GH2" else gh)(f"https://api.github.com/repos/{full}/commits/{branch}")
            if d and isinstance(d, dict) and d.get("sha"):
                ent["sha"] = d["sha"][:12]
                ent["date"] = d.get("commit", {}).get("committer", {}).get("date")
            else:
                ent["err"] = f"head:{err}"
        entries.append(ent)
        print(f"[GH {label}] {full} {'PRIVATE' if ent['private'] else ''} -> {ent['sha']} {ent['date']}", flush=True)
        time.sleep(0.25)

github_side(gh, "GH1")
github_side(gh2, "GH2")

# ---------- GITLAB ----------
page = 1
projects = []
while True:
    d, err = gl(f"https://gitlab.com/api/v4/users/{GITLAB_UID}/projects?per_page=100&page={page}")
    if err or not isinstance(d, list):
        print(f"[GL] projects page {page} ERR {err}", flush=True)
        break
    projects += d
    if len(d) < 100:
        break
    page += 1
    time.sleep(2)
skipped_del = 0
for p in projects:
    path = p["path_with_namespace"]
    name = path.split("/")[-1]
    if "deletion_scheduled" in name:
        skipped_del += 1
        continue
    branch = p.get("default_branch")
    ent = {"platform": "gitlab", "full": path, "default_branch": branch,
           "private": p.get("visibility") == "private", "fork": False,
           "pushed_at": p.get("last_activity_at"), "tokkey": "GL",
           "sha": None, "date": None}
    if branch:
        d, err = gl(f"https://gitlab.com/api/v4/projects/{p['id']}/repository/commits/{branch}")
        if d and isinstance(d, dict) and d.get("id"):
            ent["sha"] = d["id"][:12]
            ent["date"] = d.get("committed_date")
        else:
            ent["err"] = f"head:{err}"
        time.sleep(1.2)  # anti-abuse pacing
    entries.append(ent)
    print(f"[GL] {path} {'PRIVATE' if ent['private'] else ''} -> {ent['sha']} {ent['date']}", flush=True)
print(f"[GL] skipped deletion_scheduled: {skipped_del}", flush=True)

# ---------- CODEBERG ----------
page = 1
crepos = []
while True:
    d, err = cb(f"https://codeberg.org/api/v1/user/repos?limit=50&page={page}")
    if err or not isinstance(d, list):
        print(f"[CB] repos page {page} ERR {err}", flush=True)
        break
    crepos += d
    if len(d) < 50:
        break
    page += 1
for r in crepos:
    full = r["full_name"]
    branch = r.get("default_branch")
    ent = {"platform": "codeberg", "full": full, "default_branch": branch,
           "private": r.get("private", False), "fork": bool(r.get("fork")),
           "pushed_at": r.get("updated_at"), "tokkey": "CB",
           "sha": None, "date": None}
    if branch:
        d, err = cb(f"https://codeberg.org/api/v1/repos/{full}/branches/{branch}")
        if d and isinstance(d, dict) and d.get("commit", {}).get("id"):
            ent["sha"] = d["commit"]["id"][:12]
            ent["date"] = d["commit"].get("timestamp")
        else:
            ent["err"] = f"head:{err}"
    entries.append(ent)
    print(f"[CB] {full} {'PRIVATE' if ent['private'] else ''} -> {ent['sha']} {ent['date']}", flush=True)

with open(OUT, "w") as f:
    json.dump(entries, f, indent=1)

ok = sum(1 for e in entries if e["sha"])
print(f"\nTOTAL entries: {len(entries)} | with head sha: {ok} | out: {OUT}", flush=True)
