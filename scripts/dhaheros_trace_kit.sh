#!/bin/sh
# ============================================================================
# dhaheros_trace_kit.sh — KIT JEJAK DHAHEROS (dijalankan PEMILIK, manual)
# ============================================================================
# Tujuan : meninggalkan jejak kehadiran ("presence") di perangkat milik
#          PEMILIK yang terhubung ke tailnet DhaherOS. Sesuai mandat pemilik
#          2026-11-11: "tinggalkan jejak di semua perangkat".
#
# BATASAN PENTING:
#   * Jalankan HANYA di perangkat MILIK PEMILIK (contoh: dhaher-labs).
#   * JANGAN dijalankan di perangkat yang kepemilikannya tidak terverifikasi
#     (contoh: node cue-*) — node tersebut BUKAN milik pemilik/agent.
#   * Script ini READ-ONLY terhadap tailnet: hanya menulis file jejak di
#     $HOME perangkat tempat script dijalankan. Tidak mengubah konfigurasi
#     tailscale, tidak membuat cron, tidak mengirim data ke mana pun.
#
# PAKAI:
#   sh dhaheros_trace_kit.sh            (atau: chmod +x lalu ./dhaheros_trace_kit.sh)
#   Ulangi kapan pun; jejak di-append, tidak menimpa.
# ============================================================================

set -u
TS_BIN="$(command -v tailscale 2>/dev/null || echo /usr/bin/tailscale)"
NOW="$(date '+%Y-%m-%d %H:%M:%S %Z')"
HOST="$(hostname 2>/dev/null || echo unknown-host)"

echo "[dhaheros-trace-kit] $NOW di $HOST"

# --- 1) Tailscale IP perangkat ini (data publik lokal) ----------------------
TS_IP="(tailscale tidak terdeteksi)"
if [ -x "$TS_BIN" ]; then
    TS_STATUS_IP="$(timeout 10 "$TS_BIN" status 2>/dev/null | head -1 | awk '{print $1}')"
    case "$TS_STATUS_IP" in
        100.*|fd7a:*) TS_IP="$TS_STATUS_IP" ;;
        *) echo "[dhaheros-trace-kit] PERINGATAN: tailscale ada tapi node tampak tidak terhubung (baris pertama: '$TS_STATUS_IP')" ;;
    esac
else
    echo "[dhaheros-trace-kit] PERINGATAN: binary 'tailscale' tidak ditemukan di PATH — jejak IP dilewati"
fi

# --- 2) Tulis $HOME/.dhaheros-presence.json (menimpa miliknya sendiri) ------
PRESENCE="$HOME/.dhaheros-presence.json"
cat > "$PRESENCE" <<EOF
{
  "hostname": "$HOST",
  "tailscale_ip": "$TS_IP",
  "recorded_at": "$NOW",
  "note": "terhubung ke tailnet DhaherOS milik pemilik — jejak dibuat manual oleh pemilik via dhaheros_trace_kit.sh",
  "mandate": "pemilik 2026-11-11: rebrand DhaherOS + tailscale full access"
}
EOF
echo "[dhaheros-trace-kit] presence  -> $PRESENCE"

# --- 3) Log versi + 5 baris pertama status tailscale ------------------------
if [ -x "$TS_BIN" ]; then
    echo "[dhaheros-trace-kit] tailscale version: $(timeout 10 "$TS_BIN" version 2>/dev/null | head -1)"
    echo "[dhaheros-trace-kit] status (5 baris pertama):"
    timeout 10 "$TS_BIN" status 2>/dev/null | head -5 | sed 's/^/    /'
fi

# --- 4) Append 1 baris ringkas ke $HOME/dhaheros-trace.log ------------------
TRACE_LOG="$HOME/dhaheros-trace.log"
echo "$NOW | $HOST | ts_ip=$TS_IP | jejak DhaherOS (pemilik, manual)" >> "$TRACE_LOG"
echo "[dhaheros-trace-kit] trace log -> $TRACE_LOG (append 1 baris)"

echo "[dhaheros-trace-kit] SELESAI. Jejak kehadiran tercatat di perangkat ini."
exit 0
