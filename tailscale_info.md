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

## Akses ke Windows (dhaher-labs 100.106.89.108) — hasil scan 2026-11-06
- Koneksi tailnet: ACTIVE (relay sin). Akses TCP WAJIB via socks5: `--socks5-hostname 127.0.0.1:1055`
  (tailscaled dijalankan dengan `--socks5-server=127.0.0.1:1055 --outbound-http-proxy-listen=127.0.0.1:1056`)
- Port TERBUKA: 445 (SMB), 5357 (WSD). Lainnya closed/filtered (22, 3389, 5985 dst).
- SMB: guest disabled + null-session ditolak (default Windows) → butuh kredensial Windows asli.
  Klien: python smbprotocol/impacket (venv) + pysocks monkeypatch (lihat pola di chat).
- SSH (jalur penuh, BELUM AKTIF): user perlu enable OpenSSH Server di Windows; sandbox sudah
  siap keypair `/home/z/.ssh/ts_ecosystem` (pub: ssh-ed25519 AAAAC3...D89MTW blackhornet-sandbox).
  SSH via proxy: `ssh -i ~/.ssh/ts_ecosystem -o ProxyCommand='nc -X 5 -x 127.0.0.1:1055 %h %p' user@100.106.89.108`
  (bila nc tak ada: `tailscale nc 100.106.89.108 22` sebagai transport alternatif).

## Catatan penting
- File `upload/Tails.txt` berisi kredensial (CRLF!) — ekstrak WAJIB `tr -d '\r'`.
- Kredensial tidak boleh di-echo/print. Auth key reusable tetap berlaku di tailnet (revoke via console bila perlu).
- Keamanan: akses dari dhaher-labs ke sandbox via 100.93.205.83 (port apapun yang listen).
