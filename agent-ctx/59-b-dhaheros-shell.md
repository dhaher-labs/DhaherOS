# Task ID 59-b — Dhaher OS shell (frontend)

Transforms the `/` route into the **Dhaher OS** desktop shell — design language
adapted from Herald OS (MIT © Luke The Dev), rebranded Dhaher OS, wired to the
DhaherOS control plane (:3031 via gateway). All existing data wiring preserved;
fungsi hang/resume wired end-to-end.

## Files created (src/components/shell/ — new folder)
- `shell.tsx` — composition root: h-dvh column = menu bar + ONE main glass
  window (`rounded-[22px] .glass`, `mb-[72px]` reserves the dock lane) with
  sidebar + swappable page; Dock; CommandBar; BootFlash; owns `page` state +
  Cmd/Ctrl+K listener; page content keyed by page id → scroll reset +
  `animate-page-enter`.
- `shell-context.tsx` — `ShellContext` + `useShell()` (`page`, `navigate`,
  `openCommand`); consumed by menu bar, sidebar, dock, command bar.
- `pages.tsx` — page registry (Tasks, Providers, Knowledge, Memory, Events,
  Scheduler, Orgs, Settings) + `PageBody` renderer mounting the EXISTING tab
  components (no feature dropped).
- `page-header.tsx` — Herald-style header row: glass icon tile + 20px
  semibold title + 12px subtitle (+ actions slot).
- `menu-bar.tsx` — h-9 glass top bar: mobile nav trigger, Dhaher mark, bold
  page name | search button (Ctrl/Cmd+K), CP health StatusDot "CP :3031" +
  ok/degraded/down/probing label, hydration-safe WIB clock (1s).
- `sidebar.tsx` — w-56 nav (hidden <md) + shared `SidebarNavList` (reused in
  the mobile Sheet) + bottom mini health card from live health query.
- `dock.tsx` — bottom glass pill: one icon per page, tooltip labels, active
  dot, rAF-throttled mouse-distance magnification (→1.35, exponential
  falloff), disabled under reduced motion; touch = plain click nav.
- `command-bar.tsx` — glass palette (shadcn CommandDialog/cmdk): fuzzy-filtered
  pages + quick action "Buat task" (navigate Tasks + `dhos:create-task` event
  → create form focused); arrows/Enter/Esc via cmdk+Radix.
- `boot-flash.tsx` — 700ms splash (mark + "Dhaher OS"), sessionStorage skip on
  repeat views, no-animation path under reduced motion.
- `wallpaper.tsx` — fixed aurora wallpaper: deep teal/slate base + 3 blurred
  blobs on 46/52/58s drift loops + grid + SVG-noise overlays + vignette.
- `settings-page.tsx` — Settings/About: "Dhaher OS 0.1 (shell)", pretty-printed
  live health JSON (honest loading/down states), Herald OS attribution credit,
  secrets-are-REFERENCE-only security note.

## Files modified
- `src/app/page.tsx` — now `DhaherOSProviders > Shell` (shell replaces old
  header/tabs/footer composition).
- `src/app/layout.tsx` — metadata: title "Dhaher OS — Control Plane",
  description mentions DhaherOS control plane + hang/resume + Herald OS.
- `src/app/globals.css` — Dhaher OS glass design language: `.glass`,
  `.glass-soft`, `.glass-card`, `.glass-card-hover`, `.glass-input`,
  `.text-fg/-2/-3`, `.hairline-*`, `.hit` (≥44px touch expansion), wallpaper
  blob drift keyframes, `animate-page-enter`/`animate-rise`/`dhos-shimmer` +
  stagger classes, `.os-scroll` custom scrollbar, prefers-reduced-motion kill
  switch. Existing nexus/md-report styles untouched.
- `src/components/dhaheros/lib.ts` — `TaskState` += `"hung"`;
  `STATE_STYLES` restyled to semantics (running=cyan progress, hung=amber warn,
  failed/critical=rose, ok=emerald) + hung entry; `TaskActionResp` type; new
  helpers `cancelTask(id)`, `hangTask(id)`, `resumeTask(id)` — relative path +
  `XTransformPort=3031` via existing `api()`, errors surfaced as `ApiResult`.
- `src/components/dhaheros/health.ts` (NEW) — shared `useControlPlaneHealth()`
  + `healthState()` + `HEALTH_DOT`/`HEALTH_LABEL` (one cache entry shared by
  menu bar, sidebar, settings page).
- `src/components/dhaheros/tasks-tab.tsx` — TaskCard is now a div
  (role=button, keyboard openable) with nested action row
  (stopPropagation): **Hang** (only when running), **Resume** (only when
  hung), **Cancel** (running/hung) — busy per action, `qc.invalidateQueries`
  tasks+task, sonner toast success/409-error; honest runtime/budget/used
  chips only when the plane reports values; list gets stagger classes; create
  form listens for `dhos:create-task` (focus goal input).
- `src/components/dhaheros/task-detail-dialog.tsx` — Hang/Resume buttons per
  state (running→Hang+Cancel, hung→Resume+Cancel), cancel via typed helper;
  Meta tiles glassed.
- `src/components/dhaheros/ui-bits.tsx` — glass SectionCard/MiniStat/
  EmptyState/ErrorBanner (rose), shimmer LoadingRows, StateBadge renders
  Pause icon for hung (warn colors).
- `src/components/dhaheros/providers.tsx` — Sonner: top-right, 4s, glass
  classNames.
- `NOTICE.md` (NEW) — Herald OS attribution paragraph.

## Files deleted
- `src/components/dhaheros/header.tsx`, `footer.tsx` — superseded by menu bar
  (health+clock moved there) and Settings/About (credit line). No other
  references existed.

## Hang/resume wiring (where)
- Backend (already present, owned by CP agent): POST /api/tasks/:id/hang,
  POST /api/tasks/:id/resume (409 on invalid transitions).
- `lib.ts`: `hangTask(id)` / `resumeTask(id)` (+ `cancelTask(id)`).
- UI: `tasks-tab.tsx` TaskCard action row + `task-detail-dialog.tsx` actions.

## Verification
- `bun run lint` → 6 errors / 9 warnings — ALL pre-existing, outside my scope
  (scripts/*.js require-imports, kampus set-state-in-effect + unused
  eslint-disable). Zero problems introduced; zero in shell/dhaheros files.
- `bunx tsc --noEmit` filtered to my files (shell/**, dhaheros/**, page,
  layout) → clean. Pre-existing errors exist elsewhere (DhaherOS/ Bun types,
  api/nexus/kampus libs) — untouched.
- `curl localhost:3000/` → 200 (53KB), shell markup present (Dock + sidebar
  aria labels). dev.log clean, no compile errors.
- E2E through the UI's own proxy paths: POST /api/tasks (201, sleep task) →
  hang 200 (state=hung) → resume 200 (state=running) → resume-again 409
  (invalid transition) — matches backend contract.
- Control plane was DOWN when I started (restarted via its own sanctioned
  `ops/start_daemon.sh`, now supervised on :3031 — same recovery precedent as
  task 4's agent).

## BUG FOUND IN CONTROL PLANE (for CP agent 59-a — not touched by me)
- `dhaheros/src/executor.ts:249` → `ReferenceError: budgetStopped is not
  defined` in `runTask`'s report path. Repro: hang a running task, then
  cancel it (202 accepted) — when the process ends the CP **crashes**; the
  daemon auto-restarts it (FAIL 3/3 → RESTART → OK). Affected test task
  `fe0ba8ba-2a93-426f-a988-625891d7342e` is left in state `hung` with no run
  handle (resume will 409 honestly) — CP-side cleanup needed.

## Behavior not verifiable / TODO
- Dock magnification + boot flash verified by code + lint only (no browser
  screenshot capability in this env); logic is ref-safe and rAF-throttled.
- `dhos:create-task` focus path assumes Tasks page mounts within 80ms of
  navigate; if the network tab is slow the form still renders, just without
  autofocus (non-blocking).
- Pre-existing lint errors outside my scope remain (same as before my run).
