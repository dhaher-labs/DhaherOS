# R20 — Wiring Audit Antar Modul src/*.ts (bukti grep, tanpa ubah kode)

## Import map (rg '^import' src/*.ts, 19 file)
index→{paths,db,executor,adapters,knowledge,entities,memory,org,workflow,providers,scheduler,worker};
executor→{paths,db,adapters,providers,zai_local}; entities→{db,executor,org}; workflow→{db,executor,paths,org};
scheduler→{db,org,paths}; worker→{paths,db,adapters,org}; providers→{db,zai_local}; knowledge→{db,paths};
memory/org→db; db→paths; adapters/paths/zai_local→tidak import lokal (zai_local pakai `await import("z-ai-web-dev-sdk")` src/zai_local.ts:70).

## 1) Circular dependency: TIDAK ADA
DAG valid: back-edge hanya db→paths, tidak ada edge dari db/paths/adapters/zai_local balik ke consumer
(bukti: `rg '^import "\./' src/db.ts` → hanya bun:sqlite, node:fs, ./paths; `rg '^import' src/paths.ts` → node:path saja).

## 2) Hidden coupling (import path): KONSISTEN
Semua import lokal `./name` double-quote; 0 kasus `../`, 0 `.js` extension, 0 single-quote
(bukti: `rg "from ['\"](\.\./|/|.*\.js['\"])" src/*.ts` → exit 1; `rg "from '" src/*.ts` → 0 match).

## 3) Hidden coupling (semantik): executor BYPASS layer providers
src/executor.ts:13 `import { zaiChatComplete } from "./zai_local"` dipanggil langsung, padahal ada
abstraksi providers (src/providers.ts:35 juga import zaiChatComplete; executor.ts:12 import getProvider).
Risiko: logika chat zai tersebar di 2 call-site di luar registry provider.

## 4) Modul tidak di-import siapa pun (standalone entry point, bukan dead code)
`rg 'from "\./(flow|gateway|mock_provider|mock_anthropic|mock_openai)"' src/*.ts` → 0 match. Kelima file
ini bootable mandiri (Bun.serve di mock_provider.ts:10, mock_openai.ts:13, mock_anthropic.ts:13, gateway.ts:160;
argv di flow.ts:36) dan hanya direferensikan verify_at.sh:555/591 (flow), :1192-1462 (mock), :2144 (gateway).
Tidak terdaftar di package.json scripts (hanya dev/start/verify). Status: TERPAKAI via harness, tak ter-wire via import.

## 5) Modul di-import tapi fungsi tak terpakai: 1 kasus
`rg -c '\bmkdirSync\b' src/workflow.ts` → 1 (hanya baris import L17; tidak pernah dipanggil).
Audit simbol lain (zaiChatComplete, CAPABILITIES, copyFileSync, statSync, readdirSync, transitionTo,
reserveGlobalBudget, TRANSITIONS, bumpAttempt, recoverRunningTasks, DEFAULT_TIMEOUT, KNOWLEDGE_ROOT, isInside,
ARTIFACTS_ROOT, addRuntime, getProvider, registerTerminalHook, dst.) → semua ≥2 pemakaian di file tsb.

## Rekomendasi (tanpa eksekusi)
1. Hapus mkdirSync dari import workflow.ts:17. 2. Pertimbangkan pindahkan pemanggilan zaiChatComplete di
executor.ts ke providers.ts agar satu jalur. 3. Tambahkan npm script untuk gateway/mock bila ingin ter-wire resmi.
