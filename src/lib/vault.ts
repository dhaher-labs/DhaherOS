'use client'

import { create } from 'zustand'
import type { VaultEnvelope, VaultEntry, VaultKind } from './types'

// ── BLACKHORNET NEXUS — VAULT (zero-knowledge private-key + capital core) ─
// stlite law taken to its conclusion: even the treasury is browser-native.
// AES-GCM-256 key derived from the operator passphrase via PBKDF2-SHA256
// (250k iterations). Ciphertext lives in localStorage; plaintext exists
// ONLY in module memory. Nothing — not a byte — ever touches the server.
// The SENTINEL daemon sweeps this vault for auto-lock enforcement.

const STORAGE_KEY = 'blackhornet-vault-v1'
const PBKDF2_ITER = 250_000
export const AUTOLOCK_MS = 5 * 60_000

const te = new TextEncoder()
const td = new TextDecoder()

// module-level key material — never in React state, never persisted
let keyCache: CryptoKey | null = null
let saltCache: Uint8Array | null = null

// ── base64 helpers (arraybuffer-safe) ────────────────────────────────────
function b64(bytes: Uint8Array): string {
  let bin = ''
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i])
  return btoa(bin)
}

function unb64(s: string): Uint8Array {
  const bin = atob(s)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

// ── crypto core ──────────────────────────────────────────────────────────
async function deriveKey(passphrase: string, salt: Uint8Array): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', te.encode(passphrase), 'PBKDF2', false, [
    'deriveKey',
  ])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations: PBKDF2_ITER, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

async function sealEntries(entries: VaultEntry[], passphrase: string, hint?: string): Promise<VaultEnvelope> {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const key = await deriveKey(passphrase, salt)
  const ct = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    te.encode(JSON.stringify(entries)),
  )
  return {
    v: 1,
    salt: b64(salt),
    iv: b64(iv),
    ct: b64(new Uint8Array(ct)),
    createdAt: Date.now(),
    hint,
    entries: entries.length,
  }
}

async function openEnvelope(env: VaultEnvelope, passphrase: string): Promise<VaultEntry[]> {
  const salt = unb64(env.salt)
  const iv = unb64(env.iv)
  const key = await deriveKey(passphrase, salt)
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: iv as BufferSource }, key, unb64(env.ct))
  const parsed: unknown = JSON.parse(td.decode(plain))
  if (!Array.isArray(parsed)) throw new Error('vault payload corrupted')
  return parsed as VaultEntry[]
}

function loadEnvelope(): VaultEnvelope | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const env = JSON.parse(raw) as VaultEnvelope
    if (env?.v !== 1 || typeof env.salt !== 'string' || typeof env.ct !== 'string') return null
    return env
  } catch {
    return null
  }
}

function saveEnvelope(env: VaultEnvelope): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(env))
}

// ── vault runtime store (NEVER persisted — ciphertext is the only record) ─
interface VaultState {
  status: 'empty' | 'locked' | 'unlocked'
  entries: VaultEntry[]
  hint: string
  createdAt: number | null
  autolockAt: number | null
  busy: boolean
  error: string
  reveal: Record<string, boolean>

  create: (passphrase: string, hint?: string, seed?: VaultEntry[]) => Promise<boolean>
  unlock: (passphrase: string) => Promise<boolean>
  lock: () => void
  touch: () => void
  /** returns true if a sweep actually locked the vault just now */
  sweepLock: () => boolean
  addEntry: (e: { kind: VaultKind; label: string; address?: string; network?: string; value: string; capitalUsd: number; watchOnly: boolean }) => Promise<void>
  updateEntry: (id: string, patch: Partial<VaultEntry>) => Promise<void>
  removeEntry: (id: string) => Promise<void>
  toggleReveal: (id: string) => void
  wipe: () => void
  importEnvelope: (raw: string) => Promise<boolean>
}

async function reseal(entries: VaultEntry[], hint: string, createdAt: number): Promise<void> {
  if (!keyCache || !saltCache) throw new Error('vault key not resident — lock/unlock again')
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ct = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    keyCache,
    te.encode(JSON.stringify(entries)),
  )
  saveEnvelope({
    v: 1,
    salt: b64(saltCache),
    iv: b64(iv),
    ct: b64(new Uint8Array(ct)),
    createdAt,
    hint,
    entries: entries.length,
  })
}

export const useVault = create<VaultState>()((set, get) => ({
  status: 'empty',
  entries: [],
  hint: '',
  createdAt: null,
  autolockAt: null,
  busy: false,
  error: '',
  reveal: {},

  create: async (passphrase, hint, seed) => {
    if (passphrase.length < 8) {
      set({ error: 'passphrase too short — minimum 8 characters' })
      return false
    }
    if (loadEnvelope()) {
      set({ error: 'vault already exists — unlock or wipe it first' })
      return false
    }
    set({ busy: true, error: '' })
    try {
      const entries = seed ?? []
      const env = await sealEntries(entries, passphrase, hint)
      saveEnvelope(env)
      saltCache = unb64(env.salt)
      const key = await deriveKey(passphrase, saltCache)
      keyCache = key
      set({
        status: 'unlocked',
        entries,
        hint: hint ?? '',
        createdAt: env.createdAt,
        autolockAt: Date.now() + AUTOLOCK_MS,
        busy: false,
        error: '',
        reveal: {},
      })
      return true
    } catch (err) {
      set({ busy: false, error: err instanceof Error ? err.message : 'vault creation failed' })
      return false
    }
  },

  unlock: async (passphrase) => {
    const env = loadEnvelope()
    if (!env) {
      set({ error: 'no vault on this device', status: 'empty' })
      return false
    }
    set({ busy: true, error: '' })
    try {
      const entries = await openEnvelope(env, passphrase)
      saltCache = unb64(env.salt)
      keyCache = await deriveKey(passphrase, saltCache)
      set({
        status: 'unlocked',
        entries,
        hint: env.hint ?? '',
        createdAt: env.createdAt,
        autolockAt: Date.now() + AUTOLOCK_MS,
        busy: false,
        error: '',
        reveal: {},
      })
      return true
    } catch {
      set({ busy: false, error: 'wrong passphrase — decryption refused' })
      return false
    }
  },

  lock: () => {
    keyCache = null
    saltCache = null
    set({ status: 'locked', entries: [], autolockAt: null, reveal: {}, error: '' })
  },

  touch: () => {
    if (get().status === 'unlocked') set({ autolockAt: Date.now() + AUTOLOCK_MS })
  },

  sweepLock: () => {
    const st = get()
    if (st.status === 'unlocked' && st.autolockAt && Date.now() >= st.autolockAt) {
      get().lock()
      return true
    }
    return false
  },

  addEntry: async (e) => {
    const st = get()
    if (st.status !== 'unlocked') return
    const entry: VaultEntry = { ...e, id: crypto.randomUUID(), createdAt: Date.now() }
    const entries = [entry, ...st.entries]
    set({ entries, autolockAt: Date.now() + AUTOLOCK_MS })
    try {
      await reseal(entries, st.hint, st.createdAt ?? Date.now())
    } catch (err) {
      set({ error: err instanceof Error ? err.message : 'reseal failed' })
    }
  },

  updateEntry: async (id, patch) => {
    const st = get()
    if (st.status !== 'unlocked') return
    const entries = st.entries.map((e) => (e.id === id ? { ...e, ...patch } : e))
    set({ entries, autolockAt: Date.now() + AUTOLOCK_MS })
    try {
      await reseal(entries, st.hint, st.createdAt ?? Date.now())
    } catch (err) {
      set({ error: err instanceof Error ? err.message : 'reseal failed' })
    }
  },

  removeEntry: async (id) => {
    const st = get()
    if (st.status !== 'unlocked') return
    const entries = st.entries.filter((e) => e.id !== id)
    set({ entries })
    try {
      await reseal(entries, st.hint, st.createdAt ?? Date.now())
    } catch (err) {
      set({ error: err instanceof Error ? err.message : 'reseal failed' })
    }
  },

  toggleReveal: (id) =>
    set((s) => ({ reveal: { ...s.reveal, [id]: !s.reveal[id] }, autolockAt: s.autolockAt ? Date.now() + AUTOLOCK_MS : null })),

  wipe: () => {
    keyCache = null
    saltCache = null
    localStorage.removeItem(STORAGE_KEY)
    set({ status: 'empty', entries: [], hint: '', createdAt: null, autolockAt: null, reveal: {}, error: '' })
  },

  importEnvelope: async (raw) => {
    try {
      const env = JSON.parse(raw) as VaultEnvelope
      if (env?.v !== 1 || typeof env.salt !== 'string' || typeof env.iv !== 'string' || typeof env.ct !== 'string') {
        set({ error: 'not a valid vault backup envelope' })
        return false
      }
      if (loadEnvelope()) {
        set({ error: 'a vault already exists here — wipe before importing' })
        return false
      }
      saveEnvelope(env)
      set({ status: 'locked', hint: env.hint ?? '', createdAt: env.createdAt, error: '' })
      return true
    } catch {
      set({ error: 'backup file unreadable' })
      return false
    }
  },
}))

// ── formatting helpers (shared with panels) ─────────────────────────────
export function maskSecret(v: string): string {
  const s = v.trim()
  if (s.length <= 10) return '•'.repeat(Math.max(s.length, 6))
  return `${s.slice(0, 4)}${'•'.repeat(10)}${s.slice(-4)}`
}

export function formatUsd(n: number): string {
  return n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 })
}

export function vaultSpec(): string {
  return 'AES-GCM-256 · PBKDF2-SHA256 · 250k iterations · IV 96-bit · zero server'
}

/** idempotent: reflect ciphertext existence into runtime status (no key material) */
export function syncVaultStatus(): void {
  if (typeof window === 'undefined') return
  const exists = !!localStorage.getItem(STORAGE_KEY)
  const st = useVault.getState()
  if (exists && st.status === 'empty') useVault.setState({ status: 'locked' })
  if (!exists && st.status !== 'empty') useVault.setState({ status: 'empty' })
}
