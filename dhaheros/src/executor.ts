// DhaherOS control plane — executor (Bun.spawn, cwd=workspace, artifacts, timeout, cancel)
// AT-03: timeout → kill + failed (bukan sukses). AT-04: cancel → cancelled/uncertain.
// AT-09: child env BERSIH (PATH/HOME saja) — secret di env parent tidak diwarisi proses task.
// Slice-2 (AT-12 penuh): budget runtime kumulatif per task — timer budget menghentikan proses
// dgn alasan budget_exhausted; runtime tiap attempt diakumulasi (task + global).
import { mkdirSync, writeFileSync, readFileSync, existsSync, readdirSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { ARTIFACTS_ROOT } from "./paths";
import { getTask, insertEvent, transitionTo, addRuntime, TaskRow } from "./db";
import { adapterForTask, RuntimeAdapter } from "./adapters";

interface RunHandle {
  proc: ReturnType<typeof Bun.spawn>;
  cancelRequested: boolean;
  timedOut: boolean;
  budgetStopped: boolean;
  // Fungsi hang (mandat pemilik 2026-11-12): proses di-SIGSTOP; timer timeout/budget
  // DIPAUSE selama hang (sisa deadline disimpan), runtime tidak membakar waktu hang.
  hung: boolean;
  hungAt: number | null;
  hungTotalMs: number;
  startedAt: number;
  timer: ReturnType<typeof setTimeout> | null;
  budgetTimer: ReturnType<typeof setTimeout> | null;
  // Deadline ABSOLUT saat berjalan; saat di-hang disimpan sbg SISA (relatif).
  timeoutLeftMs: number;
  budgetLeftMs: number; // 0 = tanpa budget timer
}

const runs = new Map<string, RunHandle>();
const CANCEL_GRACE_MS = 3000;

// Pause timer timeout+budget: deadline absolut → sisa relatif (disimpan saat hang).
function pauseTimers(h: RunHandle): void {
  const nowMs = Date.now();
  if (h.timer) { clearTimeout(h.timer); h.timer = null; }
  if (h.budgetTimer) { clearTimeout(h.budgetTimer); h.budgetTimer = null; }
  h.timeoutLeftMs = Math.max(0, h.timeoutLeftMs - nowMs);
  if (h.budgetLeftMs > 0) h.budgetLeftMs = Math.max(0, h.budgetLeftMs - nowMs);
}

// Lanjutkan timer dengan sisa waktu; deadline yang sudah terlewat saat hang diberi
// grace 250ms lalu kill — bukan sukses palsu (AT-03/AT-12 tetap berlaku).
function resumeTimers(h: RunHandle): void {
  const nowMs = Date.now();
  const tRel = h.timeoutLeftMs;
  h.timeoutLeftMs = nowMs + tRel;
  h.timer = setTimeout(() => {
    h.timedOut = true;
    killProc(h, "SIGKILL");
  }, Math.max(250, tRel));
  if (h.budgetLeftMs > 0) {
    const bRel = h.budgetLeftMs;
    h.budgetLeftMs = nowMs + bRel;
    h.budgetTimer = setTimeout(() => {
      h.budgetStopped = true;
      killProc(h, "SIGKILL");
    }, Math.max(250, bRel));
  }
}

export function artifactsDir(taskId: string): string {
  return path.join(ARTIFACTS_ROOT, taskId);
}

export function listArtifacts(taskId: string): string[] {
  const dir = artifactsDir(taskId);
  if (!existsSync(dir)) return [];
  return readdirSync(dir).sort();
}

function childEnv(workspace: string): Record<string, string> {
  // Sengaja minimal: TIDAK mewarisi env proses kontrol (mencegah kebocoran secret, AT-09).
  return { PATH: "/usr/local/bin:/usr/bin:/bin", HOME: workspace };
}

// Kill seluruh process group (setsid menjadikan child session leader) —
// memastikan child/grandchild (mis. sleep) ikut berhenti, bukan hanya shell-nya.
// Proses ter-hang (SIGSTOP): SIGTERM baru efektif setelah SIGCONT — kirim CONT setelah sinyal
// (SIGKILL tetap efektif pada proses ter-STOP; CONT hanya flush agar TERM juga bekerja).
function killProc(handle: RunHandle, sig: "SIGTERM" | "SIGKILL"): void {
  try {
    process.kill(-handle.proc.pid, sig);
    if (handle.hung) {
      try { process.kill(-handle.proc.pid, "SIGCONT"); } catch { /* sudah mati */ }
    }
  } catch {
    try {
      handle.proc.kill(sig);
    } catch {
      /* proses sudah mati */
    }
  }
}

export async function runTask(id: string): Promise<void> {
  const t: TaskRow | null = getTask(id);
  if (!t) return;
  const dir = artifactsDir(id);
  mkdirSync(dir, { recursive: true });
  const startedAt = Date.now();

  // Fase 3: adapter runtime berversi — versi dideteksi dari binari, bukan diklaim.
  const adapter: RuntimeAdapter = adapterForTask(t.runtime);

  if (!transitionTo(id, "running", "task_running", { executor: "bun.spawn", cwd: t.workspace, runtime: adapter.name, runtime_version: adapter.version })) {
    return; // transisi ditolak state machine — jangan paksa
  }

  let proc: ReturnType<typeof Bun.spawn>;
  try {
    // CATATAN runtime (Bun 1.3.14): membaca stdout/stderr "pipe" + kill() membuat proc.exited
    // menggantung (bug pipe Bun). Solusi: tangkap output via redirect shell ke file artefak
    // (exec >stdout.txt 2>stderr.txt) — bukti tetap lengkap, tanpa deadlock, tanpa sukses palsu.
    // Fase 3: wrapper mengekspor DHOS_RUNTIME + DHOS_RUNTIME_VERSION agar versi runtime
    // ikut tercatat di artefak (stdout task yang memakainya) — bukan hanya di event.
    const scriptPath = path.join(dir, "task_command.sh");
    writeFileSync(
      scriptPath,
      `exec >'${dir}/stdout.txt' 2>'${dir}/stderr.txt'\nexport DHOS_RUNTIME='${adapter.name}'\nexport DHOS_RUNTIME_VERSION='${adapter.version}'\n${t.command}\n`,
      { mode: 0o600 }
    );
    proc = Bun.spawn(["/usr/bin/setsid", "/bin/sh", scriptPath], {
      cwd: t.workspace,
      env: childEnv(t.workspace),
      stdout: "ignore",
      stderr: "ignore",
      stdin: "ignore",
    });
  } catch (e) {
    transitionTo(id, "failed", "task_failed", { reason: "spawn_error", detail: String(e) });
    return;
  }

  const handle: RunHandle = {
    proc,
    cancelRequested: false,
    timedOut: false,
    budgetStopped: false,
    hung: false,
    hungAt: null,
    hungTotalMs: 0,
    startedAt,
    timer: null,
    budgetTimer: null,
    timeoutLeftMs: startedAt + t.timeout_sec * 1000,
    budgetLeftMs: 0,
  };
  runs.set(id, handle);
  insertEvent(id, "task_started", { pid: proc.pid, timeout_sec: t.timeout_sec, wrapper: "exec-redirect-to-artifacts", runtime: adapter.name, runtime_bin: adapter.bin, runtime_version: adapter.version });

  handle.timer = setTimeout(() => {
    handle.timedOut = true;
    killProc(handle, "SIGKILL");
  }, t.timeout_sec * 1000);

  // Budget per task (AT-12 penuh): sisa budget = budget_sec*1000 - runtime attempt sebelumnya.
  // Habis di tengah jalan → kill + failed (bukan sukses), alasan budget_exhausted.
  const budgetMs = (t.budget_sec ?? 0) * 1000;
  const usedBefore = t.runtime_used_ms ?? 0;
  if (budgetMs > 0) {
    const remainingMs = budgetMs - usedBefore;
    if (remainingMs <= 0) {
      // Guard: endpoint retry/reconcile seharusnya sudah menolak; jika lolos, hentikan segera.
      handle.budgetStopped = true;
      killProc(handle, "SIGKILL");
    } else {
      handle.budgetLeftMs = startedAt + remainingMs;
      handle.budgetTimer = setTimeout(() => {
        handle.budgetStopped = true;
        killProc(handle, "SIGKILL");
      }, remainingMs);
    }
  }

  const exitCode = await proc.exited;
  if (handle.timer) clearTimeout(handle.timer);
  if (handle.budgetTimer) clearTimeout(handle.budgetTimer);
  // Saat proses mati dalam keadaan hung, akhiri sesi hang agar akunting jujur.
  if (handle.hung && handle.hungAt !== null) {
    handle.hungTotalMs += Date.now() - handle.hungAt;
    handle.hungAt = null;
    handle.hung = false;
  }
  runs.delete(id);
  // Akunting runtime TIDAK menghitung waktu hang (fungsi hang jujur: suspend = waktu berhenti).
  const wallMs = Date.now() - handle.startedAt;
  addRuntime(id, Math.max(0, wallMs - handle.hungTotalMs)); // akumulasi budget per task + global (append)

  const stdout = existsSync(path.join(dir, "stdout.txt"))
    ? readFileSync(path.join(dir, "stdout.txt"), "utf8")
    : "";
  const stderr = existsSync(path.join(dir, "stderr.txt"))
    ? readFileSync(path.join(dir, "stderr.txt"), "utf8")
    : "";
  const durationMs = Math.max(0, wallMs - handle.hungTotalMs);

  // Keputusan state: klaim selalu konsisten dengan bukti (AT-03/AT-07).
  let nextState: string;
  let evType: string;
  let reason: string;
  if (handle.timedOut) {
    nextState = "failed";
    evType = "task_failed";
    reason = `timeout_exceeded (>${t.timeout_sec}s) → proses di-kill`;
  } else if (handle.budgetStopped) {
    nextState = "failed";
    evType = "task_failed";
    reason = `budget_exhausted: runtime kumulatif ${(usedBefore + durationMs) / 1000}s >= budget ${t.budget_sec}s (AT-12) → proses di-kill`;
  } else if (handle.cancelRequested) {
    nextState = "cancelled";
    evType = "task_cancelled";
    reason = "cancel dikonfirmasi: proses berakhir setelah sinyal cancel";
  } else if (exitCode === 0) {
    nextState = "succeeded";
    evType = "task_succeeded";
    reason = "exit_code=0";
  } else {
    nextState = "failed";
    evType = "task_failed";
    reason = `exit_code=${exitCode}`;
  }

  const meta = {
    task_id: id,
    command: t.command,
    workspace: t.workspace,
    runtime: adapter.name,
    runtime_version: adapter.version,
    exit_code: exitCode,
    timed_out: handle.timedOut,
    cancel_requested: handle.cancelRequested,
    duration_ms: durationMs,
    hung_total_ms: handle.hungTotalMs,
    state: nextState,
    reason,
    finished_at: new Date().toISOString(),
  };
  writeFileSync(
    path.join(dir, "meta.json"),
    JSON.stringify({ ...meta, stdout_bytes: stdout.length, stderr_bytes: stderr.length }, null, 2)
  );

  const ok = transitionTo(id, nextState, evType, {
    reason,
    exit_code: exitCode,
    timed_out: handle.timedOut,
    budget_stopped: handle.budgetStopped,
    duration_ms: durationMs,
    runtime: adapter.name,
    runtime_version: adapter.version,
  });
  insertEvent(id, "artifacts_written", {
    dir,
    files: ["task_command.sh", "stdout.txt", "stderr.txt", "meta.json"],
    state_after: nextState,
  });
  if (!ok) {
    // contoh: task sudah uncertain (cancel tak terkonfirmasi) lalu proses selesai —
    // state TIDAK diubah (transisi invalid ditolak); bukti tetap tersimpan.
    insertEvent(id, "artifacts_written_state_mismatch", {
      note: "proses berakhir setelah state terminal/uncertain; state tidak diubah",
      intended_state: nextState,
    });
  }
}

export function requestCancel(id: string): { status: number; body: Record<string, unknown> } {
  const t = getTask(id);
  if (!t) return { status: 404, body: { error: "task tidak ditemukan" } };

  if (t.state === "planned") {
    const ok = transitionTo(id, "cancelled", "task_cancelled", {
      reason: "cancel sebelum eksekusi dimulai",
    });
    return ok
      ? { status: 200, body: { task: getTask(id) } }
      : { status: 409, body: { error: "transisi ditolak state machine" } };
  }

  if (t.state === "running") {
    insertEvent(id, "task_cancel_requested", { state: "running" });
    const r = runs.get(id);
    if (!r) {
      // handle proses hilang (kasus luar biasa) → jangan klaim apa pun: uncertain (AT-04)
      transitionTo(id, "uncertain", "task_uncertain", {
        reason: "cancel diminta tetapi process handle tidak ada; butuh rekonsiliasi",
      });
      return { status: 202, body: { accepted: true, note: "uncertain (rekonsiliasi)" } };
    }
    r.cancelRequested = true;
    killProc(r, "SIGTERM");
    // Grace: jika tidak terkonfirmasi berhenti → uncertain (AT-04), bukan sukses palsu.
    setTimeout(() => {
      const r2 = runs.get(id);
      if (!r2) return; // runTask sudah mengonfirmasi exit → cancelled
      killProc(r2, "SIGKILL");
      setTimeout(() => {
        if (runs.has(id)) {
          transitionTo(id, "uncertain", "task_uncertain", {
            reason: "cancel tidak terkonfirmasi dalam grace period; butuh rekonsiliasi",
          });
        }
      }, CANCEL_GRACE_MS);
    }, CANCEL_GRACE_MS);
    return {
      status: 202,
      body: { accepted: true, note: "cancel dikirim; konfirmasi menunggu proses berakhir" },
    };
  }

  if (t.state === "hung") {
    // Cancel task ter-hang: SIGKILL efektif pada proses ter-STOP (killProc juga mengirim SIGCONT).
    insertEvent(id, "task_cancel_requested", { state: "hung" });
    const r = runs.get(id);
    if (!r) {
      transitionTo(id, "uncertain", "task_uncertain", {
        reason: "cancel diminta pada task hung tetapi process handle tidak ada; butuh rekonsiliasi",
      });
      return { status: 202, body: { accepted: true, note: "uncertain (rekonsiliasi)" } };
    }
    r.cancelRequested = true;
    killProc(r, "SIGKILL");
    setTimeout(() => {
      if (runs.has(id)) {
        transitionTo(id, "uncertain", "task_uncertain", {
          reason: "cancel task hung tidak terkonfirmasi dalam grace period; butuh rekonsiliasi",
        });
      }
    }, CANCEL_GRACE_MS);
    return {
      status: 202,
      body: { accepted: true, note: "cancel dikirim ke task ter-hang; konfirmasi menunggu proses berakhir" },
    };
  }

  // State terminal/uncertain: cancel = transisi invalid → 409 + event transition_denied
  // (bukti audit bahwa percobaan transisi via API ditolak state machine).
  insertEvent(id, "transition_denied", {
    from: t.state,
    to: "cancelled",
    attempted_type: "task_cancelled",
    reason: `cancel ditolak: state=${t.state} tidak boleh dibatalkan (state machine)`,
  });
  return {
    status: 409,
    body: { error: `cancel ditolak: state=${t.state} tidak boleh dibatalkan (state machine)` },
  };
}

// ---- Fungsi hang (mandat pemilik 2026-11-12) ----
// Hang = suspend proses task yang sedang berjalan (SIGSTOP process group) + pause timer
// timeout/budget. Resume = SIGCONT + timer dilanjutkan dgn sisa waktu. Waktu hang tidak
// dibakar ke runtime/budget (akunting jujur). Semua transisi ter-audit via state machine.
export function requestHang(id: string): { status: number; body: Record<string, unknown> } {
  const t = getTask(id);
  if (!t) return { status: 404, body: { error: "task tidak ditemukan" } };
  if (t.state !== "running") {
    insertEvent(id, "transition_denied", {
      from: t.state,
      to: "hung",
      reason: `hang ditolak: hanya task running yang bisa di-hang (state=${t.state})`,
    });
    return { status: 409, body: { error: `hang ditolak: state=${t.state} (hanya running yang bisa di-hang)` } };
  }
  const r = runs.get(id);
  if (!r || r.hung) {
    return { status: 409, body: { error: "run handle tidak tersedia; task tidak bisa di-hang sekarang" } };
  }
  try {
    process.kill(-r.proc.pid, "SIGSTOP");
  } catch {
    try {
      r.proc.kill("SIGSTOP");
    } catch {
      return { status: 409, body: { error: "proses sudah tidak hidup; tidak bisa di-hang" } };
    }
  }
  r.hung = true;
  r.hungAt = Date.now();
  pauseTimers(r);
  const ok = transitionTo(id, "hung", "task_hung", {
    reason: "hang diminta via API: proses di-suspend (SIGSTOP), timer timeout/budget dipause",
    pid: r.proc.pid,
  });
  if (!ok) {
    // Transisi ditolak (mis. state sudah berubah) → CONT lagi agar proses tidak yatim ter-STOP.
    r.hung = false;
    r.hungAt = null;
    resumeTimers(r);
    try { process.kill(-r.proc.pid, "SIGCONT"); } catch { /* mati */ }
    return { status: 409, body: { error: "transisi hung ditolak state machine" } };
  }
  return { status: 200, body: { task: getTask(id) } };
}

export function requestResume(id: string): { status: number; body: Record<string, unknown> } {
  const t = getTask(id);
  if (!t) return { status: 404, body: { error: "task tidak ditemukan" } };
  if (t.state !== "hung") {
    insertEvent(id, "transition_denied", {
      from: t.state,
      to: "running",
      reason: `resume ditolak: hanya task hung yang bisa di-resume (state=${t.state})`,
    });
    return { status: 409, body: { error: `resume ditolak: state=${t.state} (hanya hung yang bisa di-resume)` } };
  }
  const r = runs.get(id);
  if (!r || !r.hung) {
    return { status: 409, body: { error: "run handle tidak tersedia; task mungkin sudah berakhir saat hang" } };
  }
  try {
    process.kill(-r.proc.pid, "SIGCONT");
  } catch {
    try {
      r.proc.kill("SIGCONT");
    } catch {
      return { status: 409, body: { error: "proses sudah tidak hidup; tidak bisa di-resume" } };
    }
  }
  if (r.hungAt !== null) {
    r.hungTotalMs += Date.now() - r.hungAt;
    r.hungAt = null;
  }
  r.hung = false;
  resumeTimers(r);
  const ok = transitionTo(id, "running", "task_resumed", {
    reason: "resume diminta via API: proses dilanjutkan (SIGCONT), timer timeout/budget diteruskan dgn sisa waktu",
    pid: r.proc.pid,
    hung_total_ms_so_far: r.hungTotalMs,
  });
  if (!ok) {
    try { process.kill(-r.proc.pid, "SIGSTOP"); } catch { /* mati */ }
    return { status: 409, body: { error: "transisi running ditolak state machine" } };
  }
  return { status: 200, body: { task: getTask(id) } };
}
