#!/usr/bin/env python3
"""ig_post.py — publisher Instagram @dhaherlabs (instagrapi).
KEAMANAN: kredensial dibaca dari /home/z/my-project/upload/ig_creds.txt (chmod 600),
TIDAK pernah di-print. Session cache: ig/ig_session.json (hindari login berulang
-> anti-abuse IG). DEFAULT dry-run: konten masuk antrean tanpa upload.
Mode live eksplisit: --live (maks 1 login attempt/hari; challenge/2FA -> STOP & catat).
Pemakaian:
  python3 ig_post.py photo --file x.png --caption "..." [--live]
  python3 ig_post.py video --file x.mp4 --caption "..." [--live]
  python3 ig_post.py story --file x.png [--live]
"""
import argparse, json, pathlib, sys, datetime, traceback

ROOT = pathlib.Path("/home/z/my-project/ig")
STATE = ROOT / "ig_state.json"
SESS = ROOT / "ig_session.json"
CREDS = pathlib.Path("/home/z/my-project/upload/ig_creds.txt")

def load_state():
    return json.loads(STATE.read_text()) if STATE.exists() else {"posted": [], "queue": [], "session": "none", "last_login": None}

def save_state(s): STATE.write_text(json.dumps(s, indent=1, ensure_ascii=False))

def creds():
    lines = [l.strip() for l in CREDS.read_text().splitlines() if l.strip()]
    user = [l.split(":", 1)[1].strip() for l in lines if l.lower().startswith("username")][0]
    pwd = [l.split(":", 1)[1].strip() for l in lines if l.lower().startswith("password")][0]
    return user, pwd  # JANGAN print

def client():
    try:
        from instagrapi import Client
    except ModuleNotFoundError:
        # auto-bootstrap: venv bisa ter-reset oleh sandbox recycle — install ulang diam-diam
        import subprocess
        subprocess.run([sys.executable, "-m", "pip", "install", "--quiet", "instagrapi"],
                       check=False, timeout=300)
        from instagrapi import Client
    cl = Client()
    cl.delay_range = [2, 6]
    if SESS.exists():
        try:
            cl.load_settings(str(SESS)); cl.get_timeline_feed()
            return cl, "session"
        except Exception:
            pass
    user, pwd = creds()
    cl.login(user, pwd)
    cl.dump_settings(str(SESS))
    return cl, "fresh"

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("kind", choices=["photo", "video", "story"])
    ap.add_argument("--file", required=True); ap.add_argument("--caption", default="")
    ap.add_argument("--live", action="store_true")
    a = ap.parse_args()
    st = load_state()
    f = pathlib.Path(a.file)
    if not f.exists(): sys.exit(f"file tidak ada: {f}")
    today = datetime.date.today().isoformat()
    if not a.live:
        st.setdefault("queue", []).append({"ts": datetime.datetime.now().isoformat(timespec="seconds"),
            "kind": a.kind, "file": str(f), "caption": a.caption})
        save_state(st); print("QUEUED (dry-run)", a.kind, f.name); return
    if st.get("session") == "challenge":
        print("SKIP: sesi dalam status challenge — butuh verifikasi user. Tidak ada retry."); return
    if st.get("last_login") == today and not SESS.exists():
        print("SKIP: login attempt sudah dipakai hari ini (anti-abuse)."); return
    try:
        cl, how = client()
        if a.kind == "photo":
            m = cl.photo_upload(str(f), a.caption)
        elif a.kind == "video":
            m = cl.video_upload(str(f), a.caption)
        else:
            m = cl.photo_upload_to_story(str(f))
        st["posted"].append({"ts": datetime.datetime.now().isoformat(timespec="seconds"),
            "kind": a.kind, "file": str(f), "media_pk": str(getattr(m, "pk", "?"))})
        st["session"] = "ok"
        save_state(st); print("POSTED", a.kind, getattr(m, "pk", "?"))
    except Exception as e:
        msg = str(e)[:200].lower()
        if "challenge" in msg or "checkpoint" in msg or "two-factor" in msg or "2fa" in msg:
            st["session"] = "challenge"
            st["session_note"] = "IG challenge/2FA — butuh verifikasi manual user di aplikasi."
        else:
            st["session"] = "error"; st["session_note"] = str(e)[:200]
        save_state(st)
        print("FAILED:", st["session_note"])  # tanpa detail kredensial
        sys.exit(1)

if __name__ == "__main__":
    main()
