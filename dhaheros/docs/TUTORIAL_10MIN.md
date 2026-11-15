# TUTORIAL — 10 menit pakai Dhaher OS

Tur cepat control plane DhaherOS (`:3031`) + UI (`:3000`). Semua lokal (zero-egress),
tanpa secret di argumen/log. Detail lengkap: `docs/RUNBOOK.md`, `docs/API_REFERENCE.md`.

## Menit 0–1: start service

```bash
cd /home/z/my-project/dhaheros
rm -f ops/.daemon.stop && bash ops/start_daemon.sh   # supervisor + health loop (idempotent, anti spawn dobel)
curl -sf http://127.0.0.1:3031/api/health            # 200 = control plane hidup
```

Boot otomatis: task `running` tertinggal → `uncertain` (+ event `recovery`), event `service_boot`.

## Menit 1–2: buka UI

- Buka `http://localhost:3000` (Next.js). Pill di header menunjukkan status control plane.
- Tab utama: Tasks, Scheduler, Providers, Orgs, Knowledge. UI memanggil `:3031` lewat
  proxy relatif (`/api/...?XTransformPort=3031`) — tidak perlu set apa pun.

## Menit 2–3: create task via UI

- Form Dispatch (tab Tasks): isi **Goal** (mis. `demo halo`), **Command** (mis. `echo halo > out.txt`),
  pilih **Workspace** dari dropdown (mis. `workspaces/demo`), biarkan Timeout/Budget default → submit.
- Task: `planned → running → succeeded`; output ada di `artifacts/<task_id>/` — cek daftar Tasks.

## Menit 3–4: create task via curl

```bash
B=http://127.0.0.1:3031
RESP=$(curl -s -X POST $B/api/tasks -H 'content-type: application/json' \
  -H 'x-idempotency-key: demo-1' \
  -d '{"goal":"demo curl","command":"echo hi > out.txt","workspace":"/home/z/my-project/dhaheros/workspaces/demo"}')
ID=$(echo "$RESP" | python3 -c 'import sys,json;print(json.load(sys.stdin)["task"]["id"])')
curl -s $B/api/tasks/$ID
```

- Wajib: `goal`, `command`, `workspace` (di bawah `workspaces/`). 201 dibuat (200 bila idempoten ulang).

## Menit 4–6: hang → resume → cancel

```bash
curl -s -X POST $B/api/tasks/$ID/hang     # running → hung (event task_hung)
curl -s $B/api/tasks/$ID                  # state: hung
curl -s -X POST $B/api/tasks/$ID/resume   # hung → running lagi
curl -s -X POST $B/api/tasks/$ID/cancel   # planned/running → cancelled
```

- `hang` hanya dari `running`, `resume` hanya dari `hung`, `cancel` hanya dari
  `planned/running` — salah state → 409 `transition_denied`.

## Menit 6–7: lihat events (audit)

```bash
curl -s "$B/api/events?limit=10"               # event terbaru
curl -s "$B/api/events?task_id=$ID&limit=5"    # audit satu task
curl -s "$B/api/events/summary"                # ringkasan per tipe
```

- Event log append-only (SQLite): setiap mutasi (task_created, task_hung, task_cancelled, dst.) ter-audit.

## Menit 7–8: provider glm-chat (sudah terpasang)

- Registry sudah berisi provider **`glm-chat`** (openai-compatible → `127.0.0.1:3000`,
  model glm-4.6, secret by-reference) — TIDAK perlu daftar ulang.
- Verifikasi cepat: `curl -s $B/api/providers` lalu
  `curl -s -X POST $B/api/providers/glm-chat/test -d '{}'` → `ok:true`.
- Pakai di task: `"provider":"glm-chat"` pada POST `/api/tasks` (atau pilih di UI).

## Menit 8–10: stop dengan stop_safely

```bash
cd /home/z/my-project/dhaheros
bash ops/stop_safely.sh   # cancel semua running/planned → touch .daemon.stop → stop daemon → verifikasi :3031 bebas
```

- Urutan wajib sebelum stop: cancel task `running` dulu (service tak punya SIGTERM handler;
  langsung kill = task tertinggal). Task `uncertain` dibiarkan untuk reconcile
  (`POST /api/tasks/:id/reconcile`, wajib `idempotency_key`) — jangan dipaksa.
