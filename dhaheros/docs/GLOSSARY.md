# DhaherOS — GLOSSARY (R54)

Istilah inti control plane DhaherOS. Sumber kebenaran: header `src/*.ts`, `docs/AT_MAP.md`, `docs/RUNBOOK.md`.

- **Task** — Unit kerja di tabel `tasks` (goal, workspace, command, criteria, timeout/budget, runtime); dieksekusi di workspace-nya dengan artefak di `artifacts/<id>/`.
- **State machine** — Transisi sah task di `db.ts` (`TRANSITIONS`): `planned→running→succeeded|failed|cancelled|uncertain|hung`; transisi invalid ditolak dan ter-audit (`transition_denied`); `failed→planned` hanya via retry, `uncertain→planned` hanya via reconcile idempoten.
- **Hung/hang** — Fungsi hang (mandat pemilik 2026-11-12): proses task di-SIGSTOP, state `running→hung`; timer timeout/budget dipause (deadline disimpan sebagai sisa) sehingga waktu hang tidak membakar budget.
- **Resume** — Transisi `hung→running`: proses di-SIGCONT dan timer timeout/budget dilanjutkan dengan sisa deadline yang tersimpan.
- **Budget per-task** — Cap runtime kumulatif per task (`budget_sec`, cap 86400 via `MAX_BUDGET_SEC`); terlampaui → proses dihentikan dengan alasan `budget_exhausted`, bukan sukses.
- **Budget global** — Cap runtime kumulatif seluruh control plane (`GLOBAL_BUDGET_SEC`, default 7200, env `DHOS_GLOBAL_BUDGET_SEC`); reservasi atomik saat create task — create ditolak bila terpakai ≥ cap.
- **Uncertain** — State saat aliveness proses tidak diketahui (mis. service restart saat task `running`); tidak pernah dipalsukan menjadi sukses, wajib rekonsiliasi (idempoten atau keputusan manusia).
- **Recovery** — `recoverRunningTasks()` saat boot control plane (AT-02): semua `running→uncertain` + event `recovery`; tidak ada sukses palsu.
- **Capability** — Izin granular whitelist tertutup di `org.ts` (`task.create`, `knowledge.ingest`, dst.); `checkCapability` allow/deny selalu ter-audit (least privilege by construction).
- **Org** — Tenant organisasi (`orgs`/`org_roles`/`org_members`); role memuat set capability, akses lintas tenant ditolak (`cross_scope_read_denied`).
- **Seat/Worker** — Worker = agent otonom yang poll/claim/heartbeat/report via API (`src/worker.ts`); seat = identitas pekerja terdaftar di `runtimes/blackhornet/seats.json` dengan capability eksplisit — claim ditolak bila seat/capability tidak cocok (`worker_denied`).
- **Provider** — Registry LLM berkontrak eksplisit di `providers.ts` (openai-compatible, anthropic-messages, builtin `zai-local`); endpoint hanya lokal (127.0.0.1/sentinel), capability/field di luar kontrak → gagal eksplisit tanpa silent-ignore.
- **Secret REFERENCE** — Registry hanya menyimpan NAMA referensi (`--token-ref`); nilai disimpan di tabel `secrets` server-side dan tidak pernah keluar via API/event/log/artefak (AT-09/AT-30).
- **Kill-switch** — File `ops/.daemon.stop`: bila ada, supervisor exit bersih tanpa resurrect dan scheduler tidak membuat task; start daemon yang sah mencabutnya (`rm -f`).
- **Gateway zero-egress** — Gateway API `:3032` bind 127.0.0.1 only, upstream wajib `127.0.0.1/localhost` (selain itu ditolak start), deny-by-default + rate-limit, semua deny ter-audit via tabel `events`.
- **AT** — Acceptance Test lokal (`verify_at.sh`, ID `AT-xx`) yang dipetakan ke AT plan kanonik di `docs/AT_MAP.md`; collision ID dicatat agar klaim "AT-x PASS" tidak ambigu.
- **Evidence** — `docs/EVIDENCE.md`: hasil verify run (PASS/FAIL + bukti ringkas per AT) dari perintah nyata; tidak ada hasil diklaim tanpa bukti.
- **Daemon** — `ops/start_daemon.sh`: menjalankan control plane detached dengan health loop (gagal 3x berturut → restart anak), idempotent, berhenti permanen saat kill-switch ada.
- **Supervisor** — Loop penjaga di dalam daemon (pid di `ops/.daemon.pid`) yang memonitor dan me-restart control plane anak `:3031`, dan selalu cek kill-switch paling awal tiap iterasi.
