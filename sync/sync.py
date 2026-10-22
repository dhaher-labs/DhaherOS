#!/usr/bin/env python3
"""Group mirror copies, pick newest by committer date, mirror-push newest -> stale copies.
Modes:
  python3 sync.py plan [--only k1,k2]      # dry run, no changes
  python3 sync.py push [--only k1,k2] [--max N]
"""
import json, os, shutil, subprocess, sys, time, urllib.request, urllib.error, urllib.parse
from datetime import datetime

CREDS = "/home/z/my-project/upload/creds.txt"
INV = "/home/z/my-project/sync/inventory.json"
MIRRORS = "/home/z/my-project/sync/mirrors"
MANIFEST = "/home/z/my-project/sync/manifest.json"

def cred_line(n):
    with open(CREDS) as f:
        for i, l in enumerate(f, 1):
            if i == n:
                return l.strip()
    raise RuntimeError("cred missing")

GH1, GH2, GH3, GL, CB = cred_line(7), cred_line(14), cred_line(20), cred_line(32), cred_line(42)

def parse_dt(s):
    if not s:
        return None
    try:
        return datetime.fromisoformat(s.replace("Z", "+00:00"))
    except Exception:
        return None

def api_json(url, auth_header, method="GET", body=None):
    headers = {"User-Agent": "dhaher-sync/1.0", "Accept": "application/json", **auth_header}
    data = json.dumps(body).encode() if body is not None else None
    if data:
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(url, headers=headers, data=data, method=method)
    try:
        with urllib.request.urlopen(req, timeout=40) as resp:
            return json.load(resp), None
    except urllib.error.HTTPError as e:
        try:
            msg = json.load(e)
        except Exception:
            msg = {}
        return None, f"HTTP {e.code}: {json.dumps(msg)[:150]}"
    except Exception as e:
        return None, str(e)[:120]

def head_sha(ent):
    """Re-fetch head sha for verification (with 403 backoff retry)."""
    p = ent["platform"]
    br = ent.get("default_branch")
    if not br:
        return None, "no-branch"
    d, err = None, None
    for attempt in range(3):
        if p == "github":
            tok = gh_tok_for(ent["full"])
            d, err = api_json(f"https://api.github.com/repos/{ent['full']}/commits/{br}", {"Authorization": f"Bearer {tok}"})
        elif p == "gitlab":
            path = urllib.parse.quote(ent["full"], safe="")
            d, err = api_json(f"https://gitlab.com/api/v4/projects/{path}/repository/commits/{urllib.parse.quote(br, safe='')}", {"PRIVATE-TOKEN": GL})
        elif p == "codeberg":
            d, err = api_json(f"https://codeberg.org/api/v1/repos/{ent['full']}/branches/{urllib.parse.quote(br, safe='')}", {"Authorization": f"token {CB}"})
        else:
            return None, "unknown-platform"
        if d:
            break
        if err and "403" in str(err):
            time.sleep(25)  # secondary rate limit cooldown
            continue
        break
    if p == "github":
        return (d.get("sha", "")[:12] if d else None), err
    if p == "gitlab":
        return (d.get("id", "")[:12] if d else None), err
    return ((d.get("commit", {}) or {}).get("id", "")[:12] if d else None), err

def set_default_branch(ent, branch):
    p = ent["platform"]
    try:
        if p == "github":
            tok = gh_tok_for(ent["full"])
            api_json(f"https://api.github.com/repos/{ent['full']}", {"Authorization": f"Bearer {tok}"}, method="PATCH", body={"default_branch": branch})
        elif p == "gitlab":
            path = urllib.parse.quote(ent["full"], safe="")
            api_json(f"https://gitlab.com/api/v4/projects/{path}", {"PRIVATE-TOKEN": GL}, method="PUT", body={"default_branch": branch})
        elif p == "codeberg":
            api_json(f"https://codeberg.org/api/v1/repos/{ent['full']}", {"Authorization": f"token {CB}"}, method="PATCH", body={"default_branch": branch})
    except Exception:
        pass

def gh_tok_for(full: str) -> str:
    """Token with write access per repo owner (verified 2026-10-22)."""
    owner = full.split("/")[0]
    if owner == "mulkymalikuldhrs":
        return GH2
    if owner == "mulkymalikuldhaher":
        return GH3
    return GH1  # dhaher-labs org

def push_url(ent):
    p, full = ent["platform"], ent["full"]
    if p == "github":
        user = full.split("/")[0]
        return f"https://{user}:{gh_tok_for(full)}@github.com/{full}.git"
    if p == "gitlab":
        return f"https://oauth2:{GL}@gitlab.com/{full}.git"
    if p == "codeberg":
        return f"https://mulkymalikuldhr:{CB}@codeberg.org/{full}.git"
    raise RuntimeError(p)

def clone_url(ent):
    return push_url(ent)

def sh(cmd, **kw):
    return subprocess.run(cmd, shell=True, capture_output=True, text=True, timeout=kw.get("timeout", 300))

entries = json.load(open(INV))
entries = [e for e in entries if e.get("sha")]  # only repos with head

# group by last path segment, case-insensitive
groups = {}
for e in entries:
    key = e["full"].split("/")[-1].lower()
    groups.setdefault(key, []).append(e)

only = None
if "--only" in sys.argv:
    only = set(sys.argv[sys.argv.index("--only") + 1].split(","))

mode = "plan" if "plan" in sys.argv else "push"
maxn = int(sys.argv[sys.argv.index("--max") + 1]) if "--max" in sys.argv else 999

manifest = json.load(open(MANIFEST)) if os.path.exists(MANIFEST) else []
plan = []
for key, copies in sorted(groups.items()):
    if only and key not in only:
        continue
    if len(copies) < 2:
        plan.append({"key": key, "action": "single-source", "copies": [c["full"] for c in copies]})
        continue
    dated = []
    for c in copies:
        d = parse_dt(c["date"])
        dated.append((d, c))
    dated.sort(key=lambda x: x[0] or datetime.min.replace(tzinfo=dated[0][0].tzinfo if dated[0][0] else None), reverse=True)
    newest_dt, newest = dated[0]
    others = [c for _, c in dated[1:]]
    stale = [c for c in others if c["sha"] != newest["sha"]]
    ties = [c for c in others if c["sha"] != newest["sha"] and c["date"] and parse_dt(c["date"]) == newest_dt]
    if not stale:
        plan.append({"key": key, "action": "already-synced", "newest": newest["full"], "copies": [c["full"] for c in copies]})
        continue
    if ties:
        plan.append({"key": key, "action": "review-tie", "newest": newest["full"], "conflict": [c["full"] for c in ties]})
        continue
    plan.append({"key": key, "action": "needs-sync", "newest": newest["full"],
                 "newest_date": newest["date"], "targets": [c["full"] for c in stale],
                 "newest_branch": newest["default_branch"]})

summary = {}
for p in plan:
    summary[p["action"]] = summary.get(p["action"], 0) + 1
print("PLAN SUMMARY:", json.dumps(summary))
for p in plan:
    if p["action"] == "needs-sync":
        print(f"  SYNC  {p['key']:<32} {p['newest']} ({p['newest_date']})  ->  {', '.join(p['targets'])}")
    elif p["action"] == "review-tie":
        print(f"  TIE   {p['key']:<32} {p['newest']}  vs  {', '.join(p['conflict'])}")
    elif p["action"] == "single-source":
        print(f"  ONLY  {p['key']:<32} {p['copies'][0]}")

if mode == "plan":
    json.dump(plan, open("/home/z/my-project/sync/plan.json", "w"), indent=1)
    sys.exit(0)

todo = [p for p in plan if p["action"] == "needs-sync"][:maxn]
print(f"\nEXECUTING {len(todo)} syncs...\n", flush=True)
for p in todo:
    key = p["key"]
    newest = next(e for e in groups[key] if e["full"] == p["newest"])
    targets = [next(e for e in groups[key] if e["full"] == f) for f in p["targets"]]
    mdir = os.path.join(MIRRORS, key)
    rec = {"key": key, "newest": newest["full"], "pushes": []}
    try:
        if os.path.exists(mdir):
            shutil.rmtree(mdir)
        r = sh(f"git clone --mirror '{clone_url(newest)}' '{mdir}'")
        if r.returncode != 0:
            rec["error"] = f"clone: {r.stderr[-200:]}"
            print(f"  FAIL  {key}: clone error", flush=True)
            manifest.append(rec)
            continue
        for t in targets:
            before = t["sha"]
            if t.get("default_branch") and newest.get("default_branch") and t["default_branch"] != newest["default_branch"]:
                set_default_branch(t, newest["default_branch"])
                time.sleep(0.5)
            r1 = sh(f"git -C '{mdir}' push --mirror '{push_url(t)}'", timeout=420)
            ok1 = r1.returncode == 0
            if not ok1:  # fallback: no-deletion push
                r2 = sh(f"git -C '{mdir}' push --force --all '{push_url(t)}' && git -C '{mdir}' push --force --tags '{push_url(t)}'", timeout=420)
                ok1 = r2.returncode == 0
                errtxt = (r2.stderr or r1.stderr)[-200:]
            else:
                errtxt = r1.stderr[-150:]
            after, verr = head_sha(t)
            verified = (after == newest["sha"])
            rec["pushes"].append({"target": t["full"], "before": before, "after": after,
                                  "verified": verified, "ok": ok1, "err": None if ok1 else errtxt})
            status = "OK " if (ok1 and verified) else ("PUSH-OK-UNVERIFIED" if ok1 else "FAIL")
            print(f"  {status}  {key}: {t['full']}  {before} -> {after}", flush=True)
            time.sleep(2.5)
    except Exception as ex:
        rec["error"] = str(ex)[:200]
    finally:
        if os.path.exists(mdir):
            shutil.rmtree(mdir, ignore_errors=True)
    manifest.append(rec)
    with open(MANIFEST, "w") as f:
        json.dump(manifest, f, indent=1)

json.dump(plan, open("/home/z/my-project/sync/plan.json", "w"), indent=1)
print("\nDONE. manifest:", MANIFEST)
