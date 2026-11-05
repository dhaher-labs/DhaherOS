#!/usr/bin/env python3
"""Probe SMB dhaher-labs (100.106.89.108) via tailnet — cek login anonymous/guest."""
import sys
from impacket.smbconnection import SMBConnection

HOST = "100.106.89.108"

def try_login(user, pwd, domain="", label=""):
    try:
        c = SMBConnection(HOST, HOST, timeout=8)
        c.login(user, pwd, domain)
        shares = c.listShares()
        print(f"[{label}] LOGIN OK — shares:")
        for s in shares:
            print("   -", s["shi1_netname"][:-1], "(type %d)" % s["shi1_type"])
        c.logoff()
        return True
    except Exception as e:
        print(f"[{label}] gagal: {type(e).__name__}: {str(e)[:120]}")
        return False

if __name__ == "__main__":
    ok = try_login("", "", label="anonymous")
    if not ok:
        ok = try_login("guest", "", label="guest")
    sys.exit(0 if ok else 1)
