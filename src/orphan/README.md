# src/orphan — Arsip komponen UI yatim (run-60g, 2026-11-15 22:45 WIB)

Komponen di sini **TIDAK ter-mount** oleh route aktif mana pun (satu-satunya route: `/` →
`src/components/shell/shell.tsx` → 8 halaman Dhaher OS). Dipindah (bukan dihapus) agar repo
jujur — "professional-ready = tidak ada fitur mati". Bukti: grep import dari `src/app/**`,
`src/components/shell/**`, `src/components/dhaheros/**` → 0 referensi.

| Subdir | Isi | Asal | Sumber keputusan |
|---|---|---|---|
| `nexus/` | 18 komponen mission-control (header, footer, mission-control, control-plane-panel, role-registry-panel, direct-uplink, terminal-pane, vault-panel, memory-panel, channels-panel, sentinel-panel, artifact-panel, live-feed, agent-roster, fusion-map-dialog, phase-stepper, direction-panel, agent-icon) | `src/components/nexus/` | W-A1 → HIDE (WIRING_MATRIX §6) |
| `kampus/` | 18 komponen katalog kampus (Navbar, Hero, Footer, CatalogSection, ChatPanel, ConsultModal, ConsultSection, CompareDialog, CompareTray, CampusCard, CampusDetailDialog, CtaBand, ValueProps, FaqSection, UtilityBar, Toast, WhatsAppIcon, RegisterSW) | `src/components/kampus/` | W-A2 → HIDE (WIRING_MATRIX §6) |
| `dhaheros-legacy/` | header.tsx + footer.tsx Control Center versi lama (tergantikan `shell/menu-bar.tsx` + `shell/shell.tsx`) | `src/components/dhaheros/` | W-A3 → HAPUS dead code; diarsip karena kebijakan no-permanent-delete |

Catatan:
- Import internal tetap valid: file memakai alias `@/lib/*`, `@/components/ui/*` yang tetap
  ter-resolve dari lokasi baru (tsconfig `paths: {"@/*": ["./src/*"]}`).
- Endpoint yang tadinya hanya dipakai komponen ini tetap hidup (`/api/chat`, `/api/phase`,
  `/api/search`, `/api/registry/roles`, `/api/control/tasks/*`, `/api/kampus-chat`) — lihat
  WIRING_MATRIX.md §4.2 (W-D13–W-D15) untuk keputusan lanjutan.
- Untuk menghidupkan kembali: remount sebagai halaman shell baru (W-A1 perlu audit token
  `sk-…` di channels-panel — jangan persist client-side tanpa enkripsi). Lihat
  `dhaheros/docs/WIRING_MATRIX.md` §6.
