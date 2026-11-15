# R29 — Chaos Engineer: crash-recovery drill (kill -9) pada instance SCRATCH

2026-11-15 · Scope: chaos drill RINGAN pada instance scratch terisolasi (BUKAN live :3031/:3032).
Metode: env override — `DHOS_DATA_DIR=/tmp/chaos-r29` + `DHOS_PORT=3039` (pola AT-BK-02/R16:
override port & data dir di src/paths.ts L10-12/L21-24; db scratch = /tmp/chaos-r29/dhaheros.db).
Catatan jujur: launch pertama (`nohup … &`) mati saat sesi shell berakhir — bukan bug CP;
relaunch detached `setsid` → stabil. Drill dijalankan pada CP scratch pid 26991.

## Timeline drill (bukti nyata)
1. Start scratch :3039 → `/api/health` 200 ok (log: `recovery: 0 task running→uncertain`).
2. POST /api/tasks (x-idempotency-key r29-chaos-1): goal "echo sleep 30", command `sleep 30`,
   timeout 60 → task `9f07b621-4113-450d-8542-05f3e5a43266` state=**running**.
3. CHAOS: `kill -9` CP scratch (26991) saat running → health :3039 HTTP 000 (conn refused).
4. Start ulang scratch (data dir & port sama) → health 200; log: `recovery: 1 task running→uncertain`.

## Verifikasi recovery (pola AT-OS-05)
- task.state = **uncertain** (tanpa succeeded/failed palsu).
- Event trail task: task_created → task_running → task_started → **recovery**
  `{from:"running",to:"uncertain",reason:"service restart: aliveness proses tidak diketahui…"}`.
- Event `service_boot` terakhir: `recovered_running_to_uncertain = 1`.
- Live utuh: :3031 (pid 23633) tetap HTTP 200; :3032 (pid 23901) tidak tersentuh sepanjang drill.

## Hasil & next
- PASS: kill -9 saat running → restart → uncertain + event `recovery` + boot recovered=1,
  tanpa sukses palsu (state machine AT-02/AT-OS-05 berfungsi di instance scratch).
- Bukti db murni di /tmp/chaos-r29 (dihapus setelah drill); workspace ws-at01 hanya dipakai
  sebagai cwd command (`sleep 30`), tidak ada file repo yang ditulis selain dokumen ini.
- Next: kill -9 saat workflow multi-task berjalan + reconcile uncertain→planned→succeeded di scratch.
