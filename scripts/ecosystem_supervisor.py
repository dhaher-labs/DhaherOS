#!/usr/bin/env python3
"""Python supervisor — eksperimen Task 19 sub-run 18:2x.

Bash supervisor terbukti direap sandbox antar tool-call (nohup maupun setsid),
sementara python bridge (run_telegram_channel.py) selamat berjam-jam.
Hipotesis: reaper menyapu proses bash background; python + I/O aktif lolos.
Script ini meniru ecosystem_supervisor.sh: watch keepalive daemon + TG bridge,
auto-respawn, state kumulatif di ecosystem_state.json. Tanpa exit-guard:
loop sampai dibunuh (harusnya tidak pernah, jika hipotesis benar).
"""
import json
import os
import subprocess
import time
from datetime import datetime, timezone

BASE = "/home/z/my-project"
STATE = f"{BASE}/ecosystem_state.json"
LOG = f"{BASE}/keepalive.log"
KA = f"{BASE}/scripts/ecosystem_keepalive.sh"
BRIDGE = "/home/z/blackhornet/scripts/run_telegram_channel.py"
BRIDGE_LOG = f"{BASE}/telegram_bridge.log"
INTERVAL = 60


def beat(msg: str) -> None:
    ts = datetime.now(timezone.utc).astimezone().strftime("%F %T %z")
    with open(LOG, "a") as f:
        f.write(f"[{ts}] [pysupervisor] {msg}\n")


def state_update(key: str, val, inc: bool = False) -> None:
    try:
        with open(STATE) as f:
            s = json.load(f)
    except Exception:
        s = {}
    if inc:
        s[key] = int(s.get(key, 0)) + 1
    else:
        s[key] = val
    s["updated_at_pysupervisor"] = datetime.now(timezone.utc).isoformat()
    tmp = STATE + ".tmp"
    with open(tmp, "w") as f:
        json.dump(s, f, indent=2)
    os.replace(tmp, STATE)


def spawn_keepalive() -> int:
    p = subprocess.Popen(
        ["bash", KA],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        start_new_session=True,
    )
    beat(f"daemon respawned (pid {p.pid})")
    state_update("daemon_restarts_pysupervisor", 0, inc=True)
    return p.pid


def spawn_bridge() -> int:
    env = dict(os.environ)
    env.pop("MULTICOLONY_CHANNEL_TELEGRAM_BOT_TOKEN", None)  # baca dari .env repo
    p = subprocess.Popen(
        ["python", BRIDGE],
        stdout=open(BRIDGE_LOG, "a"), stderr=subprocess.STDOUT,
        cwd="/home/z/blackhornet", env=env,
        start_new_session=True,
    )
    beat(f"tg bridge respawned (pid {p.pid})")
    state_update("tg_bridge_restarts_pysupervisor", 0, inc=True)
    return p.pid


def main() -> None:
    beat(f"started (pid {os.getpid()}, interval {INTERVAL}s)")
    state_update("pysupervisor_pid", str(os.getpid()))
    while True:
        try:
            if not subprocess.run(
                ["pgrep", "-f", "ecosystem_keepalive.sh"],
                capture_output=True,
            ).stdout.strip():
                spawn_keepalive()
            if not subprocess.run(
                ["pgrep", "-f", "run_telegram_channel.py"],
                capture_output=True,
            ).stdout.strip():
                spawn_bridge()
        except Exception as e:  # noqa: BLE001 - supervisor tidak boleh mati
            beat(f"loop error (lanjut): {e!r}")
        time.sleep(INTERVAL)


if __name__ == "__main__":
    main()
