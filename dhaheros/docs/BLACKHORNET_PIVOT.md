# BLACKHORNET PIVOT — DL-37 (2026-11-06)

> Decision log: `dhaheros/PIVOT_RECORD.md` DL-37. Canonical plan:
> `upload/V2DhaherOS_Plan.md` v1.6.

## TL;DR

BlackHornet (Python autonomous-agent colony, paper-trading, source lost) was
**not deleted**. Per owner directive 2026-11-06 it was pivoted into a **runtime
layer inside DhaherOS**.

## What BlackHornet WAS (legacy, per `scripts/repo_meta.json` pre-pivot)

- **BlackHornet v7.0.0** — "autonomous agent colony platform (clean rebuild).
  Paper-trading only."
- Topics: autonomous-agents, multi-agent-systems, quant, hedge-fund,
  paper-trading, trading-platform, python, pytest. **Stack:** Python + pytest.
- **Source gone** — `bh.git` corrupt, `/home/z/blackhornet` absent. Remote
  mirrors (codeberg / github) are **legacy**, kept in `repo_meta.json` for
  historical reference; do not expect current code.

## What BlackHornet IS NOW (post-DL-37, run-33)

The runtime/execution layer inside DhaherOS:

- **Python runtime** via the adapter contract at
  `dhaheros/runtimes/blackhornet/` (python3 adapter).
- **11 execution seats** (CMDR HORNET et al.) — the engine the 595-role Role
  Registry (`src/data/dhaheros/roles.json`) maps onto, not 595 personas
  (anti persona-sprawl, Plan §15).
- **Mission pipeline** — `mission.py` driving seat-bound task execution.
- Identity "blackhornet" preserved as a runtime label; project identity is
  **DhaherOS** (Personal / Project / Institution OS).

## Plan references

- **Plan §10** — Runtime/adapter contract: report task dispatch+context,
  identity/status, output/artifacts/proof, errors/timeout/cancel/exit,
  resource/cost, resume refs. Adapter manifest: runtime, contract version,
  transport, tested-capabilities only; unsupported → explicit.
- **Plan §13 Tahap 6** — Tools/provider/credential/remote access: tool/provider
  contract, permission scope, host/origin policy, server-side secret reference,
  tested-capability list, sandbox/egress tests with synthetic payloads,
  explicit owner approval before any outbound provider request.
- **`PIVOT_RECORD.md`** — DL-37 + DL-38 (P0 CONTINUE, P1 Control Plane v1
  active). 11 runtime seats remain the execution engine.

## Status (run-33) & Safety

- Runtime layer built run-33: python3 adapter + 11 seats + `mission.py` at
  `dhaheros/runtimes/blackhornet/`. `scripts/repo_meta.json` rebranded
  (name=DhaherOS, version=0.33.0, release_tag=null, topics refreshed).
  `scripts/restore_bh.sh` health-checks dhaheros/ first, falls back to
  DHOS_LEGACY network clone with warning.
- **Safety (unchanged):** no push outside the 12-hour autonomous window · no
  new cron · no echo of token/credential values · local sandbox only; ship
  follows the autonomous-12h window when requested.
