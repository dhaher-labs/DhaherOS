#!/usr/bin/env python3
"""Explicit-target sync: mirror-push from source copy to stale copies (platform-disambiguated).
Fallback: default-branch-only push when GitHub rules reject side branches."""
import json, os, shutil, subprocess, sys, time, urllib.request, urllib.error, urllib.parse

CREDS = "/home/z/my-project/upload/creds.txt"
INV = "/home/z/my-project/sync/inventory.json"
MIRRORS = "/home/z/my-project/sync/mirrors"

def cred_line(n):
    with open(CREDS) as f:
        for i, l in enumerate(f, 1):
            if i == n:
                return l.strip()
    raise RuntimeError("cred missing")

GH1, GH2, GH3, GL, CB = cred_line(7), cred_line(14), cred_line(20), cred_line(32), cred_line(42)

def gh_tok_for(full):
    owner = full.split("/")[0]
    return {"mulkymalikuldhrs": GH2, "mulkymalikuldhaher": GH3}.get(owner, GH1)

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
        return None, f"HTTP {e.code}"
    except Exception as e:
        return None, str(e)[:100]

def url_of(platform, full):
    if platform == "github":
        user = full.split("/")[0]
        return f"https://{user}:{gh_tok_for(full)}@github.com/{full}.git"
    if platform == "gitlab":
        return f"https://oauth2:{GL}@gitlab.com/{full}.git"
    if platform == "codeberg":
        return f"https://mulkymalikuldhr:{CB}@codeberg.org/{full}.git"
    raise RuntimeError(platform)

def head_sha(platform, full, branch):
    if not branch:
        return None, "no-branch"
    d, err = None, None
    for _ in range(2):
        if platform == "github":
            d, err = api_json(f"https://api.github.com/repos/{full}/commits/{branch}", {"Authorization": f"Bearer {gh_tok_for(full)}"})
        elif platform == "gitlab":
            d, err = api_json(f"https://gitlab.com/api/v4/projects/{urllib.parse.quote(full, safe='')}/repository/commits/{urllib.parse.quote(branch, safe='')}", {"PRIVATE-TOKEN": GL})
        else:
            d, err = api_json(f"https://codeberg.org/api/v1/repos/{full}/branches/{urllib.parse.quote(branch, safe='')}", {"Authorization": f"token {CB}"})
        if d:
            break
        if err and "403" in str(err):
            time.sleep(15)
        else:
            break
    if platform == "github":
        return (d.get("sha", "")[:12] if d else None), err
    if platform == "gitlab":
        return (d.get("id", "")[:12] if d else None), err
    return (((d or {}).get("commit") or {}).get("id", "")[:12] if d else None), err

def cb_default_branch(full):
    d, _ = api_json(f"https://codeberg.org/api/v1/repos/{full}", {"Authorization": f"token {CB}"})
    return (d or {}).get("default_branch")

def sh(cmd, timeout=420):
    return subprocess.run(cmd, shell=True, capture_output=True, text=True, timeout=timeout)

entries = json.load(open(INV))
def get_ent(platform, full):
    return next((e for e in entries if e["platform"] == platform and e["full"] == full), None)

# (source, [(t_platform, t_full), ...])
JOBS = [
    (("codeberg", "Dhaher-Labs/Quant-Nanggroe-AI"), [("codeberg", "mulkymalikuldhr/Quant-Nanggroe-AI"), ("gitlab", "mulkymalikuldhr/Quant-Nanggroe-AI"), ("github", "mulkymalikuldhaher/Quant-Nanggroe-AI"), ("github", "mulkymalikuldhrs/Quant-Nanggroe-AI"), ("github", "dhaher-labs/Quant-Nanggroe-AI")]),
    (("gitlab", "mulkymalikuldhr/blackhornet"), [("codeberg", "mulkymalikuldhr/blackhornet"), ("github", "mulkymalikuldhaher/BlackHornet")]),
    (("github", "mulkymalikuldhrs/BioWallet"), [("codeberg", "mulkymalikuldhr/biowallet")]),
    (("github", "mulkymalikuldhrs/oke-mekanik-mobile-service"), [("codeberg", "mulkymalikuldhr/oke-mekanik-mobile-service")]),
    (("github", "mulkymalikuldhrs/SolSniperX"), [("codeberg", "Dhaher-Labs/SolSniperX"), ("gitlab", "mulkymalikuldhr/SolSniperX"), ("github", "dhaher-labs/SolSniperX")]),
    (("gitlab", "mulkymalikuldhr/Trading-Plan-AI"), [("codeberg", "mulkymalikuldhr/Trading-Plan-AI"), ("github", "dhaher-labs/Trading-Plan-AI")]),
    (("codeberg", "Dhaher-Labs/TradingAgents"), [("gitlab", "mulkymalikuldhr/TradingAgents"), ("github", "dhaher-labs/TradingAgents")]),
    (("gitlab", "mulkymalikuldhr/Vibe-Trading"), [("codeberg", "Dhaher-Labs/Vibe-Trading"), ("github", "dhaher-labs/Vibe-Trading")]),
    (("gitlab", "mulkymalikuldhr/Seulawah-Dynamics"), [("codeberg", "Dhaher-Labs/Seulawah-Dynamics")]),
    (("codeberg", "Dhaher-Labs/Seulawah-Framework"), [("gitlab", "mulkymalikuldhr/Seulawah-Framework")]),
]

only = sys.argv[1].split(",") if len(sys.argv) > 1 else None
results = []
for (splat, sfull), targets in JOBS:
    if only and sfull.split("/")[-1].lower() not in only:
        continue
    src = get_ent(splat, sfull)
    if not src or not src.get("sha"):
        print(f"SKIP {sfull}: source missing/no-sha", flush=True)
        continue
    ssha, sbranch = src["sha"], src["default_branch"]
    mdir = os.path.join(MIRRORS, "x-" + sfull.split("/")[-1].lower().replace(".", "_"))
    try:
        if os.path.exists(mdir):
            shutil.rmtree(mdir)
        r = sh(f"git clone --quiet --mirror '{url_of(splat, sfull)}' '{mdir}'")
        if splat == "gitlab":
            time.sleep(20)  # GitLab anti-abuse pacing after any GL op
        if r.returncode != 0:
            print(f"SRCFAIL {sfull}: {r.stderr[-120:]}", flush=True)
            results.append({"source": sfull, "error": "clone-fail"})
            continue
        for tpl, tfull in targets:
            tgt = get_ent(tpl, tfull)
            tbranch = (tgt or {}).get("default_branch") or sbranch
            before, _ = head_sha(tpl, tfull, tbranch)
            if before == ssha:
                print(f"  SKIP {tfull} (already {ssha})", flush=True)
                continue
            turl = url_of(tpl, tfull)
            if tpl == "gitlab":
                time.sleep(25)  # spacing before GitLab receive-pack
            r1 = sh(f"git -C '{mdir}' push --quiet --mirror '{turl}'")
            mode = "mirror"
            if r1.returncode != 0:
                r2 = sh(f"git -C '{mdir}' push --quiet --force '{turl}' +{sbranch}:refs/heads/{tbranch}")
                mode = "default-branch-only"
                r1 = r2
            time.sleep(2.5)
            after, _ = head_sha(tpl, tfull, tbranch)
            ok = r1.returncode == 0
            verified = after == ssha
            if tpl == "codeberg" and tfull.endswith("oke-mekanik-mobile-service") and ok:
                cbd = cb_default_branch(tfull)
                if cbd and cbd != sbranch:
                    r3 = sh(f"git -C '{mdir}' push --quiet --force '{turl}' +{sbranch}:refs/heads/{cbd}")
                    after, _ = head_sha(tpl, tfull, cbd)
                    verified = after == ssha
            tag = "OK " if (ok and verified) else ("UNV" if ok else "FAIL")
            print(f"  {tag} [{mode[:4]}] {sfull} -> {tfull}  {before} -> {after}", flush=True)
            results.append({"source": sfull, "target": tfull, "platform": tpl, "mode": mode,
                            "before": before, "after": after, "ok": ok, "verified": verified,
                            "err": None if ok else r1.stderr[-200:]})
    finally:
        if os.path.exists(mdir):
            shutil.rmtree(mdir, ignore_errors=True)

with open("/home/z/my-project/sync/manifest2.json", "w") as f:
    json.dump(results, f, indent=1)
print("\nDONE", len(results), "push records")
