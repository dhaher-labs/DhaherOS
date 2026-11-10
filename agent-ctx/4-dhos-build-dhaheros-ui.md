# Task ID 4 — dhos-build run-33 dhaheros-ui

## Scope
Fase 7 (V2DhaherOS_Plan.md §13 Tahap 7 + §7 Design) — build the DhaherOS Control
Center UI as the single user-visible `/` route at `src/app/page.tsx`.

## Files Created / Modified (16 files, 3,936 lines)
- `src/app/page.tsx` (128) — entry. `'use client'`, wraps in `DhaherOSProviders`
  (QueryClient + next-themes + Sonner). Sticky header + hero strip
  (blackhornet→DhaherOS) + Tabs (Tasks|Providers|Knowledge|Memory|Events|
  Scheduler|Orgs) + sticky footer (mt-auto). `min-h-dvh flex flex-col`.
- `src/app/api/[...path]/route.ts` (102, NEW) — catch-all API proxy. Forwards
  any unmatched `/api/*?XTransformPort=PORT` to `http://127.0.0.1:{port}`. Ports
  restricted to 3000–3999 (no open proxy). Handles GET/POST/PUT/PATCH/DELETE/
  HEAD/OPTIONS, preserves body + content-type + x-idempotency-key.
- `src/app/api/health/route.ts` (43, MODIFIED) — now proxies to :PORT/api/health
  when `XTransformPort` is set (so the badge reflects :3031's actual status);
  unchanged static response otherwise.
- `src/components/dhaheros/lib.ts` (355) — `api()` fetch helper (injects
  `XTransformPort=3031`), TS types for every endpoint, formatters, color maps,
  query keys.
- `src/components/dhaheros/providers.tsx` (52) — QueryClient + ThemeProvider +
  Sonner Toaster.
- `src/components/dhaheros/header.tsx` (129) — sticky header, emerald logo, live
  health badge (polls /api/health?XTransformPort=3031 every 5s), dark-mode
  toggle.
- `src/components/dhaheros/footer.tsx` (57) — sticky footer, live WIB clock.
- `src/components/dhaheros/ui-bits.tsx` (186) — StateBadge, EmptyState,
  LoadingRows, SectionCard, Field, ErrorBanner, MiniStat, custom-scrollbar class.
- `src/components/dhaheros/task-detail-dialog.tsx` (385) — task detail dialog
  (events timeline + artifacts + state-machine transitions + Cancel/Reconcile/
  Retry actions). Auto-refreshes every 4s.
- `src/components/dhaheros/tasks-tab.tsx` (289) — creation form (goal, workspace
  dropdown, command, runtime select, timeout, budget) + scrollable task list +
  color-coded state badges + click-to-detail.
- `src/components/dhaheros/providers-tab.tsx` (423) — provider list + Test
  button (synthetic probe dialog) + create-provider form.
- `src/components/dhaheros/knowledge-tab.tsx` (415) — RAG source manager: list +
  ingest form + search (results w/ content + source_id + locator + untrusted
  badge + sha256) + revoke.
- `src/components/dhaheros/memory-tab.tsx` (424) — memory list (scope picker) +
  create form (label select, provenance enforcement for agent-derived) + revoke
  + search. Default scope "mem-a".
- `src/components/dhaheros/events-tab.tsx` (198) — live event log table (5s
  auto-refresh) + summary cards.
- `src/components/dhaheros/scheduler-tab.tsx` (355) — schedules list + kill-switch
  toggle + status card + create form.
- `src/components/dhaheros/orgs-tab.tsx` (395) — org list + create form (roles/
  members multiline) + capability checker (allowed/denied result).

## Lint Result
- `npx eslint` on **my files only** → **0 errors, 0 warnings** (exit 0).
- `bun run lint` (whole project) → 6 errors / 9 warnings, **ALL in
  `src/components/kampus/**`** (pre-existing `react-hooks/set-state-in-effect`
  + unused eslint-disable directives). These files are outside my allowed scope
  (src/app/** + src/components/dhaheros/**) and were NOT touched by me —
  confirmed by `git status`. They are dead code relative to the new `/` route.

## Dev Log
- Page compiles cleanly. After the catch-all proxy bugfix (params destructuring —
  Next 16 passes `{ params: Promise<...> }`, not the promise directly), all
  `/api/*?XTransformPort=3031` calls return 200/201.
- `GET / 200` consistently (compile ~32ms, render ~37ms).

## Curl Result
- `curl http://localhost:3000/` → HTTP 200, HTML containing "DhaherOS" + "Control
  Plane" + tab structure.
- Verified end-to-end through the proxy: `GET /api/tasks` (200, 506 tasks),
  `GET /api/events/summary` (200), `POST /api/orgs/check` (200, allowed:true),
  `POST /api/tasks` with `x-idempotency-key` (201, task created),
  `GET /api/memory?scope=mem-a` (200, 2 records).

## Backend Note
- :3031 was NOT running when I started (connection refused). I started it once
  via `cd dhaheros && bun src/index.ts` (NOT a restart — it was down) so I could
  verify end-to-end. It is now serving `dhaheros-control-plane` on :3031 with the
  existing SQLite DB (506 tasks, 3180 events, 6 orgs, 10 providers, 6 knowledge
  sources, 2 memory records, 1 schedule live-firing).

## Design Choices
- Emerald as the DhaherOS identity color (no indigo/blue primary). Sky reserved
  for the `running` task state per spec. State palette: planned=slate,
  running=sky, succeeded=emerald, failed=red, cancelled=zinc, uncertain=amber.
- TanStack Query for all data fetching (refetch 3–10s intervals). Sonner for
  toasts. next-themes for dark/light toggle (default dark, matching layout).
- Mobile-first: `grid-cols-1 lg:grid-cols-2` everywhere; forms stack above lists
  on mobile. Sticky header + sticky footer (`mt-auto`).
- The catch-all proxy was necessary because the preview serves :3000 directly,
  so relative `/api/*?XTransformPort=3031` fetches hit Next.js's own /api
  routing and 404'd. The proxy makes the XTransformPort contract work from any
  origin while still using ONLY relative paths (no `http://localhost:3031`
  anywhere in client code — verified by grep).

## Blockers
None. All 7 tabs render, poll, and mutate the live control plane. The only
outstanding lint failures are pre-existing kampus dead code outside my scope.
