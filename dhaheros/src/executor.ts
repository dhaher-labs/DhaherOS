// DhaherOS control plane — executor (Bun.spawn, cwd=workspace, artifacts, timeout, cancel)
// AT-03: timeout → kill + failed (bukan sukses). AT-04: cancel → cancelled/uncertain.
// AT-09: child env BERSIH (PATH/HOME saja) — secret di env parent tidak diwarisi proses task.
import { mkdirSync, writeFileSync, readdirSync, existsSync } from "node:fs";
import path from "node:path";
import { ARTIFACTS_ROOT } from "./paths";
import { getTask, insertEvent, transitionTo, TaskRow } from "./db";

interface RunHandle {
  proc: ReturnType<typeof Bun.spawn>;
  cancelRequested: boolean;
  timedOut: boolean;
}

const runs = new Map<string, RunHandle>();
const CANCEL_GRACE_MS = 3000;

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

export async function runTask(id: string): Promise<void> {
  const t: TaskRow | null = getTask(id);
  if (!t) return;
  const dir = artifactsDir(id);
  mkdirSync(dir, { recursive: true });
  const startedAt = Date.now();

  if (!transitionTo(id, "running", "task_running", { executor: "bun.spawn", cwd: t.workspace })) {
    return; // transisi ditolak state machine — jangan paksa
  }

  let proc: ReturnType<typeof Bun.spawn>;
  try {
    proc = Bun.spawn(["/bin/sh", "-c", t.command], {
      cwd: t.workspace,
      env: childEnv(t.workspace),
      stdout: "pipe",
      stderr: "pipe",
      stdin: "ignore",
    });
  } catch (e) {
    transitionTo(id, "failed", "task_failed", { reason: "spawn_error", detail: String(e) });
    return;
  }

  const handle: RunHandle = { proc, cancelRequested: false, timedOut: false };
  runs.set(id, handle);
  insertEvent(id, "task_started", { pid: proc.pid, timeout_sec: t.timeout_sec });

  const timer = setTimeout(() => {
    handle.timedOut = true;
    try {
      proc.kill("SIGKILL");
    } catch {
      /* sudah mati */
    }
  }, t.timeout_sec * 1000);

  const outP = new Response(proc.stdout as ReadableStream).text();
  const errP = new Response(proc.stderr as ReadableStream).text();
  const exitCode = await proc.exited;
  clearTimeout(timer);
  runs.delete(id);

  const stdout = await outP;
  const stderr = await errP;
  const durationMs = Date.now() - startedAt;

  writeFileSync(path.join(dir, "stdout.txt"), stdout);
  writeFileSync(path.join(dir, "stderr.txt"), stderr);

  // Keputusan state: klaim selalu konsisten dengan bukti (AT-03/AT-07).
  let nextState: string;
  let evType: string;
  let reason: string;
  if (handle.timedOut) {
    nextState = "failed";
    evType = "task_failed";
    reason = `timeout_exceeded (>${t.timeout_sec}s) → proses di-kill`;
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
    exit_code: exitCode,
    timed_out: handle.timedOut,
    cancel_requested: handle.cancelRequested,
    duration_ms: durationMs,
    state: nextState,
    reason,
    finished_at: new Date().toISOString(),
  };
  writeFileSync(path.join(dir, "meta.json"), JSON.stringify(meta, null, 2));

  const ok = transitionTo(id, nextState, evType, {
    reason,
    exit_code: exitCode,
    timed_out: handle.timedOut,
    duration_ms: durationMs,
  });
  insertEvent(id, "artifacts_written", {
    dir,
    files: ["stdout.txt", "stderr.txt", "meta.json"],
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
    try {
      r.proc.kill("SIGTERM");
    } catch {
      /* proses sudah mati */
    }
    // Grace: jika tidak terkonfirmasi berhenti → uncertain (AT-04), bukan sukses palsu.
    setTimeout(() => {
      const r2 = runs.get(id);
      if (!r2) return; // runTask sudah mengonfirmasi exit → cancelled
      try {
        r2.proc.kill("SIGKILL");
      } catch {
        /* noop */
      }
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

  return {
    status: 409,
    body: { error: `cancel ditolak: state=${t.state} tidak boleh dibatalkan (state machine)` },
  };
}
