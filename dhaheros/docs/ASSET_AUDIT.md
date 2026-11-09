# DhaherOS — ASSET AUDIT (Fase 0, run-0)

- Task ID: 52 (dhos-build run-0)
- Tanggal audit: 2026-11-09 (waktu eksekusi lihat bukti perintah di bawah)
- Metode: SEMUA nilai di bawah diverifikasi dengan perintah nyata pada mesin ini (bukan asumsi). Tidak ada isi file credential dibaca/ditampilkan.
- Sumber kebenaran spesifikasi: `/home/z/my-project/upload/V2DhaherOS_Plan.md` v1.6 (§12 MVP, §13 roadmap) — hanya dibaca, tidak diedit.

## 1. Toolchain (diverifikasi via `--version`)

| Tool | Status | Versi (output nyata) |
|---|---|---|
| bun | TERSEDIA | `bun --version` → 1.3.14 |
| node | TERSEDIA | `node --version` → v24.22.2 |
| python3 | TERSEDIA | `python3 --version` → Python 3.12.16 (modul `sqlite3` OK, SQLite 3.53.1) |
| git | TERSEDIA | `git --version` → 2.47.3 |
| rustc | TIDAK TERSEDIA | `which rustc` → not found |
| cargo | TIDAK TERSEDIA | `which cargo` → not found |

Catatan: `scripts/install_rust.sh` ada di `/home/z/my-project/scripts/` (belum dieksekusi; pemasangan Rust = keputusan material terkait G-BSTACK, tidak dilakukan otomatis).

## 2. Aset ekosistem

### 2.1 Repo Blackhornet
- Working tree `/home/z/blackhornet` (sesuai teks PROGRESS.md/plan): **TIDAK ADA** — `git -C /home/z/blackhornet` → `fatal: cannot change to ... No such file or directory`.
- Yang ada: **bare mirror** `/home/z/my-project/bh.git`:
  - `git log -1` → HEAD `c0a026f27700bcf7330f18fe14a465651da69029` | 2026-11-09 07:04:54 +0000 | subjek `1b8eb751-c1e3-4bf7-876d-89f010917516-cron`
  - branch: `main` (satu-satunya) | tag: **tidak ada** | `rev-list --all --count` → 1481 objek.
- Kebijakan run-0: repo ini TIDAK disentuh (hard rule task). Tidak ada push/fetch/clone.

### 2.2 Dashboard Nexus :3000
- `curl http://localhost:3000/` → **HTTP 200** (±0.02s), proses `next-server` pid 1173 (terlihat di `ss -tlnp`).
- `<title>` = "DHAHER-OS CONTROL PLANE — Blackhornet Nexus Runtime" (Next.js).
- Status: hidup dan melayani; tidak dimodifikasi (hard rule).

### 2.3 Scripts (`/home/z/my-project/scripts/`, ringkas)
29 entri, antara lain: `ecosystem_supervisor{,.sh,_v2.sh,_v3.sh}.sh`, `ecosystem_keepalive.sh`, `mirror_sync_{apply,check}.sh`, `repo_mirror_sync.sh`, `discover_remotes.sh`, `push_all*.sh`, `repo_audit.sh`, `audit_other_repos.py`, `build_role_registry.ts`, `install_rust.sh`, `patch_guard_v3.py`, `guardian_daily*.sh`. (Inventaris nama saja; isi tidak diaudit di run-0.)

### 2.4 Mini-services
- `/home/z/my-project/mini-services/` berisi 1 service: **`yao-hub`** (isi: `package.json` + `node_modules`; tanpa src terlihat pada listing tingkat atas).

### 2.5 Credential store (keberadaan dicatat, isi DISSEMBUNYIKAN — tidak pernah dibaca)
- `/home/z/my-project/upload/creds.txt` — ADA (isi disembunyikan)
- `/home/z/my-project/upload/ig_creds.txt` — ADA (isi disembunyikan)
- `/home/z/my-project/upload/repo credential.txt` — ADA (isi disembunyikan)
- `/home/z/my-project/upload/vercel token.txt` — ADA (isi disembunyikan)
- Salinan `creds.txt` juga ada di root `/home/z/my-project/` — ADA (isi disembunyikan).

### 2.6 Workspace DhaherOS `/home/z/my-project/dhaheros/`
- `DhaherOS_Plan.md` (salinan lokal 131 KB, 6 Nov — jangan diedit), `PIVOT_RECORD.md`, `PROGRESS.md` (board koordinasi), `docs/` (baru), `src/` (baru). Git lokal belum diinisialisasi sebelum run-0.

## 3. Keputusan prototype TS+SQLite (asumsi A1) — CONTINUE / REVISE / STOP

**Keputusan run-0: CONTINUE** (berlaku untuk Fase 0/1 prototipe saja, reversibel, bukan keputusan bahasa final).

Justifikasi berbasis bukti di atas:
1. **Rust toolchain absen** (rustc/cargo not found) → jalur Rust butuh instalasi + keputusan material (G-BSTACK tetap OPEN). Jalur TS siap hari ini: bun 1.3.14 + node v24.22.2 terverifikasi.
2. **`bun:sqlite` built-in** → persistence SQLite tanpa dependensi eksternal (zero-install), memenuhi batasan slice-1.
3. Plan §13 Tahap 0 eksplisit meminta "prototype kecil sebelum MVP dikunci"; plan §12 menyebut "Rust" sebagai draft kandidat, bukan keputusan — jadi prototipe TS tidak melanggar sumber kebenaran, hanya mengisi iris yang aman.
4. Prototipe terkurung di `/home/z/my-project/dhaheros/` (workspace terpisah, A2) → risiko terhadap aset produksi (:3000, bh.git) ≈ nol.

**Syarat revisi/stop (pemicu):** (a) pemilik memilih bahasa final ≠ TS; (b) AT gate Fase 1 tidak dapat diluluskan setelah perbaikan wajar; (c) dependensi eksternal mulai dibutuhkan di luar zero-install. Saat itu terjadi, keputusan dinaikkan ke board PROGRESS.md sebagai blocker, bukan diam-diam dilanjutkan.

## 4. Batas audit
- Tidak membaca isi file token/credential mana pun (hanya `ls` nama file).
- Tidak melakukan push/fetch/clone remote; tidak menyentuh `/home/z/my-project/bh.git` di luar perintah metadata read-only di atas.
- Toolchain lain (docker, dsb.) belum diaudit — bisa ditambah pada run berikutnya bila relevan.

## 5. Catatan lanjutan (recheck)
- 2026-11-09T09:48Z (run-0, sebelum commit): entri eval-log Task 51 menyebut `/home/z/blackhornet` "sudah di-restore". Recheck `git -C /home/z/blackhornet log -1` → masih `No such file or directory`. Kesimpulan audit §2.1 tetap: working tree tidak ada; bare mirror `bh.git` adalah sumber metadata yang tersedia. Pernyataan pihak lain tidak diadopsi tanpa verifikasi.
