'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  Download,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  Lock,
  LockKeyhole,
  Plus,
  Sprout,
  Terminal,
  Trash2,
  Upload,
  Wallet,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  useVault,
  maskSecret,
  formatUsd,
  vaultSpec,
  syncVaultStatus,
  AUTOLOCK_MS,
} from '@/lib/vault'
import { usePulse } from '@/lib/sentinel'
import type { VaultKind } from '@/lib/types'

// ── BLACKHORNET NEXUS — VAULT PANEL ──────────────────────────────────────
// Zero-knowledge private-key + capital core. Keys live ONLY in this
// browser: AES-GCM sealed, passphrase-derived, auto-locked by SENTINEL.
// Capital figures are operator-declared (no exchange uplink = no leak).

const KIND_META: Record<VaultKind, { icon: typeof KeyRound; label: string; accent: string }> = {
  private_key: { icon: KeyRound, label: 'PRIVATE KEY', accent: 'text-amber-400' },
  seed_phrase: { icon: Sprout, label: 'SEED PHRASE', accent: 'text-emerald-400' },
  wallet: { icon: Wallet, label: 'WALLET', accent: 'text-teal-300' },
  api_key: { icon: Terminal, label: 'API KEY', accent: 'text-purple-400' },
  note: { icon: FileText, label: 'NOTE', accent: 'text-zinc-400' },
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: string }) {
  return (
    <div className="rounded-lg border border-zinc-800/80 bg-zinc-950/60 px-2.5 py-2">
      <p className="font-mono text-[9px] tracking-[0.2em] text-zinc-600">{label}</p>
      <p className={`mt-0.5 truncate font-mono text-[13px] font-bold ${accent ?? 'text-zinc-200'}`}>{value}</p>
    </div>
  )
}

function CreateForm() {
  const create = useVault((s) => s.create)
  const busy = useVault((s) => s.busy)
  const [pass, setPass] = useState('')
  const [pass2, setPass2] = useState('')
  const [hint, setHint] = useState('')
  const [local, setLocal] = useState('')

  const submit = async () => {
    setLocal('')
    if (pass !== pass2) {
      setLocal('passphrases do not match')
      return
    }
    await create(pass, hint || undefined)
  }

  return (
    <div className="space-y-2.5">
      <p className="text-[11px] leading-snug text-zinc-500">
        Create the vault master passphrase. It derives the AES key via PBKDF2 —{' '}
        <span className="text-amber-400/90">it is never stored and cannot be recovered</span>. Losing it means the
        ciphertext is forever unreadable.
      </p>
      <Input
        type="password"
        value={pass}
        onChange={(e) => setPass(e.target.value)}
        placeholder="master passphrase (min 8 chars)"
        aria-label="Master passphrase"
        className="h-9 border-zinc-800 bg-zinc-950/80 font-mono text-[12px] text-zinc-200"
      />
      <Input
        type="password"
        value={pass2}
        onChange={(e) => setPass2(e.target.value)}
        placeholder="repeat passphrase"
        aria-label="Repeat passphrase"
        className="h-9 border-zinc-800 bg-zinc-950/80 font-mono text-[12px] text-zinc-200"
      />
      <Input
        value={hint}
        onChange={(e) => setHint(e.target.value)}
        placeholder="passphrase hint (stored in clear — optional)"
        aria-label="Passphrase hint"
        className="h-9 border-zinc-800 bg-zinc-950/80 font-mono text-[12px] text-zinc-200"
      />
      {(local || useVault.getState().error) && (
        <p className="font-mono text-[10.5px] text-rose-400">{local || useVault.getState().error}</p>
      )}
      <Button
        onClick={() => void submit()}
        disabled={busy || pass.length < 8}
        className="h-9 w-full bg-amber-400 font-mono text-[11px] font-bold tracking-[0.15em] text-zinc-950 hover:bg-amber-300"
      >
        <LockKeyhole className="mr-1.5 h-3.5 w-3.5" /> {busy ? 'DERIVING KEY…' : 'FORGE VAULT'}
      </Button>
    </div>
  )
}

function UnlockForm() {
  const unlock = useVault((s) => s.unlock)
  const busy = useVault((s) => s.busy)
  const error = useVault((s) => s.error)
  const hint = useVault((s) => s.hint)
  const wipe = useVault((s) => s.wipe)
  const importEnvelope = useVault((s) => s.importEnvelope)
  const [pass, setPass] = useState('')
  const [confirmWipe, setConfirmWipe] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  return (
    <div className="space-y-2.5">
      <p className="text-[11px] leading-snug text-zinc-500">
        Vault sealed on this device. Enter the master passphrase to derive the key and decrypt.
        {hint && <span className="block text-[10px] text-zinc-600">hint: {hint}</span>}
      </p>
      <Input
        type="password"
        value={pass}
        onChange={(e) => setPass(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && pass) void unlock(pass)
        }}
        placeholder="master passphrase"
        aria-label="Vault passphrase"
        className="h-9 border-zinc-800 bg-zinc-950/80 font-mono text-[12px] text-zinc-200"
      />
      {error && <p className="font-mono text-[10.5px] text-rose-400">{error}</p>}
      <Button
        onClick={() => void unlock(pass)}
        disabled={busy || !pass}
        className="h-9 w-full bg-amber-400 font-mono text-[11px] font-bold tracking-[0.15em] text-zinc-950 hover:bg-amber-300"
      >
        <LockKeyhole className="mr-1.5 h-3.5 w-3.5" /> {busy ? 'DERIVING…' : 'UNLOCK'}
      </Button>
      <div className="flex items-center gap-2 pt-1">
        <Button
          variant="outline"
          size="sm"
          onClick={() => fileRef.current?.click()}
          className="h-7 flex-1 border-zinc-800 bg-zinc-950/60 font-mono text-[10px] tracking-widest text-zinc-400"
        >
          <Upload className="mr-1 h-3 w-3" /> IMPORT BACKUP
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          aria-label="Import vault backup"
          onChange={async (e) => {
            const f = e.target.files?.[0]
            if (!f) return
            const raw = await f.text()
            await importEnvelope(raw)
            e.target.value = ''
          }}
        />
        {confirmWipe ? (
          <Button
            variant="destructive"
            size="sm"
            onClick={() => wipe()}
            onMouseLeave={() => setConfirmWipe(false)}
            className="h-7 flex-1 font-mono text-[10px] tracking-widest"
          >
            <AlertTriangle className="mr-1 h-3 w-3" /> CONFIRM WIPE
          </Button>
        ) : (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setConfirmWipe(true)}
            className="h-7 flex-1 border-rose-400/30 bg-zinc-950/60 font-mono text-[10px] tracking-widest text-rose-400/80 hover:border-rose-400/60 hover:text-rose-300"
          >
            <Trash2 className="mr-1 h-3 w-3" /> WIPE
          </Button>
        )}
      </div>
    </div>
  )
}

function AddEntryForm({ onDone }: { onDone: () => void }) {
  const addEntry = useVault((s) => s.addEntry)
  const [kind, setKind] = useState<VaultKind>('private_key')
  const [label, setLabel] = useState('')
  const [network, setNetwork] = useState('EVM')
  const [address, setAddress] = useState('')
  const [value, setValue] = useState('')
  const [capital, setCapital] = useState('0')
  const [watchOnly, setWatchOnly] = useState(false)

  const submit = async () => {
    if (!label.trim() || !value.trim()) return
    await addEntry({
      kind,
      label: label.trim().slice(0, 80),
      network: kind === 'note' || kind === 'api_key' ? undefined : network.trim().slice(0, 16),
      address: address.trim().slice(0, 120) || undefined,
      value: value.trim(),
      capitalUsd: Math.max(0, Number(capital) || 0),
      watchOnly,
    })
    setLabel('')
    setAddress('')
    setValue('')
    setCapital('0')
    setWatchOnly(false)
    onDone()
  }

  return (
    <div className="space-y-2 rounded-lg border border-amber-400/20 bg-amber-400/[0.03] p-2.5">
      <div className="grid grid-cols-2 gap-2">
        <Select value={kind} onValueChange={(v) => setKind(v as VaultKind)}>
          <SelectTrigger className="h-8 border-zinc-800 bg-zinc-950/80 font-mono text-[11px] text-zinc-300">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="border-zinc-800 bg-zinc-950 font-mono text-[11px]">
            {Object.entries(KIND_META).map(([k, m]) => (
              <SelectItem key={k} value={k}>
                {m.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="label — e.g. main hotwallet"
          aria-label="Entry label"
          className="h-8 border-zinc-800 bg-zinc-950/80 font-mono text-[11px] text-zinc-300"
        />
      </div>
      {(kind === 'private_key' || kind === 'wallet' || kind === 'seed_phrase') && (
        <div className="grid grid-cols-2 gap-2">
          <Input
            value={network}
            onChange={(e) => setNetwork(e.target.value)}
            placeholder="network"
            aria-label="Network"
            className="h-8 border-zinc-800 bg-zinc-950/80 font-mono text-[11px] text-zinc-300"
          />
          <Input
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="public address"
            aria-label="Public address"
            className="h-8 border-zinc-800 bg-zinc-950/80 font-mono text-[11px] text-zinc-300"
          />
        </div>
      )}
      <Input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={kind === 'note' ? 'secret note' : 'secret value — private key / seed / key'}
        aria-label="Secret value"
        className="h-8 border-zinc-800 bg-zinc-950/80 font-mono text-[11px] text-zinc-300"
      />
      <div className="flex items-center gap-2">
        <Input
          type="number"
          min="0"
          step="any"
          value={capital}
          onChange={(e) => setCapital(e.target.value)}
          placeholder="capital USD"
          aria-label="Capital in USD"
          className="h-8 flex-1 border-zinc-800 bg-zinc-950/80 font-mono text-[11px] text-zinc-300"
        />
        <div className="flex items-center gap-1.5 rounded border border-zinc-800 bg-zinc-950/80 px-2 py-1">
          <span className="font-mono text-[9px] tracking-widest text-zinc-500">WATCH</span>
          <Switch checked={watchOnly} onCheckedChange={setWatchOnly} aria-label="Watch-only entry" />
        </div>
      </div>
      <Button
        onClick={() => void submit()}
        disabled={!label.trim() || !value.trim()}
        className="h-8 w-full bg-amber-400/90 font-mono text-[10.5px] font-bold tracking-[0.15em] text-zinc-950 hover:bg-amber-300"
      >
        <Plus className="mr-1 h-3 w-3" /> SEAL ENTRY INTO VAULT
      </Button>
    </div>
  )
}

function UnlockedConsole() {
  const entries = useVault((s) => s.entries)
  const reveal = useVault((s) => s.reveal)
  const toggleReveal = useVault((s) => s.toggleReveal)
  const removeEntry = useVault((s) => s.removeEntry)
  const lock = useVault((s) => s.lock)
  const autolockAt = useVault((s) => s.autolockAt)
  const error = useVault((s) => s.error)
  const beats = usePulse((s) => s.beats) // sentinel heartbeat re-renders countdown
  const [showAdd, setShowAdd] = useState(false)
  const [confirmId, setConfirmId] = useState<string | null>(null)

  useEffect(() => {
    // any interaction re-arms the auto-lock timer
    const arm = () => useVault.getState().touch()
    window.addEventListener('pointerdown', arm)
    window.addEventListener('keydown', arm)
    return () => {
      window.removeEventListener('pointerdown', arm)
      window.removeEventListener('keydown', arm)
    }
  }, [])

  const total = useMemo(() => entries.reduce((acc, e) => acc + (e.capitalUsd || 0), 0), [entries])
  const byNetwork = useMemo(() => {
    const map = new Map<string, number>()
    for (const e of entries) {
      const k = e.network ?? (e.kind === 'api_key' ? 'api' : e.kind === 'note' ? 'note' : 'unassigned')
      map.set(k, (map.get(k) ?? 0) + (e.capitalUsd || 0))
    }
    return [...map.entries()].sort((a, b) => b[1] - a[1])
  }, [entries])

  const remaining = autolockAt ? Math.max(0, autolockAt - Date.now()) : AUTOLOCK_MS
  const lockPct = Math.round((remaining / AUTOLOCK_MS) * 100)
  void beats // heartbeat triggers re-render for the countdown

  const exportBackup = () => {
    const raw = localStorage.getItem('blackhornet-vault-v1')
    if (!raw) return
    const blob = new Blob([raw], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `blackhornet-vault-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <span className="flex items-center gap-1.5 font-mono text-[10px] tracking-[0.2em] text-emerald-400">
          <LockKeyhole className="h-3.5 w-3.5" /> UNLOCKED
        </span>
        <Badge variant="outline" className="h-4.5 border-zinc-800 px-1.5 font-mono text-[9px] tracking-widest text-zinc-500">
          {entries.length} ENTRIES
        </Badge>
        <Button
          variant="outline"
          size="sm"
          onClick={lock}
          className="ml-auto h-7 border-zinc-800 bg-zinc-950/60 font-mono text-[10px] tracking-widest text-zinc-400 hover:text-amber-300"
        >
          <Lock className="mr-1 h-3 w-3" /> LOCK NOW
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Stat label="TOTAL CAPITAL" value={formatUsd(total)} accent="text-amber-300" />
        <Stat label="AUTO-LOCK" value={`${Math.ceil(remaining / 1000)}s`} accent={lockPct > 40 ? 'text-emerald-300' : 'text-rose-300'} />
      </div>

      {byNetwork.length > 0 && (
        <div className="space-y-1">
          {byNetwork.map(([k, v]) => (
            <div key={k} className="flex items-center gap-2">
              <span className="w-20 truncate font-mono text-[9.5px] tracking-widest text-zinc-500">{k.toUpperCase()}</span>
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-zinc-900">
                <div
                  className="h-full rounded-full bg-amber-400/70"
                  style={{ width: `${total > 0 ? Math.max(4, (v / total) * 100) : 4}%` }}
                />
              </div>
              <span className="font-mono text-[9.5px] text-zinc-400">{formatUsd(v)}</span>
            </div>
          ))}
        </div>
      )}

      {error && <p className="font-mono text-[10.5px] text-rose-400">{error}</p>}

      {showAdd ? (
        <AddEntryForm onDone={() => setShowAdd(false)} />
      ) : (
        <Button
          variant="outline"
          onClick={() => setShowAdd(true)}
          className="h-8 w-full border-amber-400/30 bg-zinc-950/60 font-mono text-[10.5px] tracking-[0.15em] text-amber-300 hover:border-amber-400/60"
        >
          <Plus className="mr-1 h-3 w-3" /> ADD KEY / CAPITAL
        </Button>
      )}

      <ul className="nexus-scroll max-h-72 space-y-1.5 overflow-y-auto pr-1">
        {entries.length === 0 && (
          <li className="py-6 text-center font-mono text-[11px] tracking-widest text-zinc-600">
            — vault sealed empty —<br />
            <span className="text-[10px] text-zinc-700">add private keys, wallets, api keys, notes + capital</span>
          </li>
        )}
        {entries.map((e) => {
          const meta = KIND_META[e.kind]
          const Icon = meta.icon
          const shown = reveal[e.id]
          return (
            <li key={e.id} className="rounded-lg border border-zinc-800/80 bg-zinc-950/50 px-2.5 py-2">
              <div className="flex items-center gap-2">
                <Icon className={`h-3.5 w-3.5 shrink-0 ${meta.accent}`} />
                <span className="min-w-0 flex-1 truncate text-[11.5px] text-zinc-300">{e.label}</span>
                {e.network && (
                  <Badge variant="outline" className="h-4 shrink-0 border-zinc-800 px-1 font-mono text-[8.5px] tracking-widest text-zinc-500">
                    {e.network.toUpperCase()}
                  </Badge>
                )}
                {e.watchOnly && (
                  <Badge variant="outline" className="h-4 shrink-0 border-teal-300/30 px-1 font-mono text-[8.5px] tracking-widest text-teal-300">
                    WATCH
                  </Badge>
                )}
                {e.capitalUsd > 0 && (
                  <span className="shrink-0 font-mono text-[10px] font-bold text-amber-300">{formatUsd(e.capitalUsd)}</span>
                )}
              </div>
              {(e.address || e.value) && (
                <div className="mt-1.5 space-y-1">
                  {e.address && (
                    <p className="truncate font-mono text-[9.5px] text-zinc-600">
                      <span className="text-zinc-700">addr:</span> {e.address}
                    </p>
                  )}
                  <div className="flex items-center gap-1.5">
                    <code className="nexus-scroll min-w-0 flex-1 truncate rounded border border-zinc-800/60 bg-black/40 px-1.5 py-1 font-mono text-[10px] text-zinc-400">
                      {shown ? e.value : maskSecret(e.value)}
                    </code>
                    <button
                      aria-label={shown ? 'Hide secret' : 'Reveal secret'}
                      onClick={() => toggleReveal(e.id)}
                      className="shrink-0 rounded p-1 text-zinc-600 hover:bg-zinc-800 hover:text-amber-300"
                    >
                      {shown ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </button>
                    <button
                      aria-label={`Remove entry ${e.label}`}
                      onClick={() => {
                        if (confirmId === e.id) {
                          void removeEntry(e.id)
                          setConfirmId(null)
                        } else setConfirmId(e.id)
                      }}
                      onMouseLeave={() => setConfirmId(null)}
                      className={`shrink-0 rounded p-1 hover:bg-zinc-800 ${confirmId === e.id ? 'text-rose-400' : 'text-zinc-600 hover:text-rose-400'}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </li>
          )
        })}
      </ul>

      <div className="flex items-center gap-2 border-t border-zinc-800/60 pt-2">
        <Button
          variant="outline"
          size="sm"
          onClick={exportBackup}
          className="h-7 flex-1 border-zinc-800 bg-zinc-950/60 font-mono text-[10px] tracking-widest text-zinc-400"
        >
          <Download className="mr-1 h-3 w-3" /> EXPORT ENCRYPTED BACKUP
        </Button>
      </div>

      <p className="font-mono text-[9px] leading-relaxed tracking-wider text-zinc-700">
        {vaultSpec()} · plaintext exists only in this tab's memory · capital figures are operator-declared [DECLARED],
        not live market data
      </p>
    </div>
  )
}

export function VaultPanel() {
  const status = useVault((s) => s.status)

  useEffect(() => {
    syncVaultStatus()
  }, [])

  return (
    <section aria-label="Zero-knowledge vault" className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4">
      <h2 className="mb-3 flex items-center gap-2 font-mono text-xs font-bold tracking-[0.2em] text-zinc-300">
        <KeyRound className="h-4 w-4 text-amber-400" /> VAULT · CAPITAL CORE
        <span className="ml-auto font-mono text-[10px] tracking-widest text-zinc-600">ZERO-KNOWLEDGE</span>
      </h2>
      {status === 'empty' && <CreateForm />}
      {status === 'locked' && <UnlockForm />}
      {status === 'unlocked' && <UnlockedConsole />}
    </section>
  )
}
