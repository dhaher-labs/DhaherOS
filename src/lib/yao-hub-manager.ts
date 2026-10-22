import { spawn } from 'child_process'
import { openSync, readFileSync, writeFileSync, appendFileSync } from 'fs'

/**
 * Keeps the self-hosted Yao Agents hub (Go engine, port 5099) alive by
 * spawning it as a detached child of the Next.js server process.
 * The platform keeps the Next.js server alive, therefore its children persist
 * across tool-call boundaries (unlike processes spawned directly from a shell).
 */

const YAO_BIN = '/home/z/yao/bin/yao'
const YAO_CWD = '/home/z/yao/app-root/app'
const YAO_LOG = '/home/z/yao/hub.log'
const YAO_PIDFILE = '/home/z/yao/hub.pid'
const YAO_HEALTH = process.env.YAO_HUB_URL ?? 'http://127.0.0.1:5099/'

let spawning = false
let lastEnsure = 0

function isPidAlive(pid: number): boolean {
  try {
    const cmdline = readFileSync(`/proc/${pid}/cmdline`, 'utf8')
    return cmdline.includes('yao')
  } catch {
    return false
  }
}

function findRunningYaoPid(): number | null {
  try {
    const pid = Number(readFileSync(YAO_PIDFILE, 'utf8').trim())
    if (pid > 0 && isPidAlive(pid)) return pid
  } catch {
    /* no pidfile */
  }
  return null
}

async function isHealthy(): Promise<boolean> {
  try {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 1500)
    const res = await fetch(YAO_HEALTH, { signal: ctrl.signal, cache: 'no-store' })
    clearTimeout(timer)
    return res.ok
  } catch {
    return false
  }
}

export async function ensureYaoHub(): Promise<boolean> {
  if (spawning) return false
  const now = Date.now()
  if (now - lastEnsure < 3000) return true // debounce
  lastEnsure = now

  if (await isHealthy()) return true

  spawning = true
  try {
    const stale = findRunningYaoPid()
    if (stale) {
      try {
        process.kill(stale, 'SIGKILL')
      } catch {
        /* already gone */
      }
      await new Promise((r) => setTimeout(r, 500))
    }

    appendFileSync(YAO_LOG, `\n[hub-manager] ${new Date().toISOString()} spawning yao engine\n`)
    const out = openSync(YAO_LOG, 'a')

    const child = spawn(YAO_BIN, ['start'], {
      cwd: YAO_CWD,
      detached: true,
      stdio: ['ignore', out, out],
      env: { ...process.env, HOME: '/home/z' },
    })
    child.unref()
    writeFileSync(YAO_PIDFILE, String(child.pid ?? 0))

    for (let i = 0; i < 30; i++) {
      await new Promise((r) => setTimeout(r, 500))
      if (await isHealthy()) return true
    }
    return false
  } finally {
    spawning = false
  }
}

export async function yaoHubStatus(): Promise<{ healthy: boolean; pid: number | null }> {
  const healthy = await isHealthy()
  let pid: number | null = null
  try {
    const raw = Number(readFileSync(YAO_PIDFILE, 'utf8').trim())
    if (raw > 0 && isPidAlive(raw)) pid = raw
  } catch {
    /* ignore */
  }
  return { healthy, pid }
}
