# Tailscale Ecosystem Connection

## Status
- Node sandbox : **blackhornet-sandbox** — 100.93.205.83 (linux, non-root userspace-networking)
- Peer USER    : **dhaher-labs** — 100.106.89.108 (Windows)
- Tailnet      : kymulky@
- Status konek : ONLINE, ping via DERP ~84–97 ms (2026-11-06)

## Instalasi (non-root, sandbox tanpa /dev/net/tun & sudo)
- Binary statis : `/home/z/.tailscale-bin/` (tailscale + tailscaled v1.104.5)
- Mode          : `--tun=userspace-networking` (tidak butuh TUN kernel/root)
- Socket        : `/home/z/.tailscale/tailscaled.sock`
- State         : `/home/z/.tailscale/tailscaled.state` (reconnect otomatis setelah crash)
- Log           : `/home/z/.tailscale/tailscaled.log`

## CLI (SELALU pakai --socket karena path non-default)
```
/home/z/.tailscale-bin/tailscale --socket=/home/z/.tailscale/tailscaled.sock status
/home/z/.tailscale-bin/tailscale --socket=/home/z/.tailscale/tailscaled.sock ip -4
/home/z/.tailscale-bin/tailscale --socket=/home/z/.tailscale/tailscaled.sock ping 100.106.89.108
```

## Persistence
- `tailscaled` di-watchdog oleh **ecosystem_supervisor v3** (cycle 60s): jika proses mati,
  supervisor restart otomatis + beat `tailscaled DOWN` di keepalive.log.
- Auth key sudah dikonsumsi sekali saat `up` — tidak perlu up ulang; state persisten.

## Catatan penting
- File `upload/Tails.txt` berisi kredensial (CRLF!) — ekstrak WAJIB `tr -d '\r'`.
- Kredensial tidak boleh di-echo/print. Auth key reusable tetap berlaku di tailnet (revoke via console bila perlu).
- Keamanan: akses dari dhaher-labs ke sandbox via 100.93.205.83 (port apapun yang listen).
