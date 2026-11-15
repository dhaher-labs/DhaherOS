# R56 — CI Engineer (DhaherOS)

**Artifak:** `ops/pre_commit.sh` (60 baris bash, `set -euo pipefail`, executable; satu-satunya file + laporan ini yang dibuat).

**Fungsi gate (3 tahap):**
1. `bun build --target=bun` kelima entry: `src/index.ts`, `src/gateway.ts`, `src/worker.ts`, `src/executor.ts`, `src/flow.ts` → wajib 0 error (outdir ke temp `mktemp -d`, dihapus via trap EXIT).
2. TODO/FIXME baru vs baseline `HEAD` — diff added lines di `src/` + file untracked `src/`, hanya di-list (max 20), tidak fail build.
3. Deny-scan pola token (AWS AKIA, GitHub `gh[pousr]_`, `sk-`, Slack `xox`, PEM private key, `Bearer`, kv `token/secret/...: "…"`) pada staged files; match **tidak dicetak** (hanya file + jumlah hit) → exit 1 bila kena.

**Bukti run (sekali, manual, tanpa install hook):**
```
$ bash ops/pre_commit.sh   → EXIT=0
ok: index, gateway, worker, executor, flow (bun 1.3.14)
TODO drift: (none) | token scan: skip — tidak ada file staged
RESULT: PASS — build 0 error, TODO drift ter-list, tidak ada token di staged files
```

**Batasan dipatuhi:** tidak push/fetch, tidak edit PROGRESS/worklog/ROLE_MATRIX/EVIDENCE/verify_at.sh, tidak sentuh /home/z/blackhornet, tidak cron, tidak `git hooks install`, token tidak di-echo.
**Next:** jalankan manual sebelum commit; bila ingin enforcement, wiring ke hook adalah keputusan owner.
