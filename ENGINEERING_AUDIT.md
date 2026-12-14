# Shadow Hunter — engineering audit and progress log

**Audit branch:** `arena/c1910658-shadow-hunter`
**Base:** `b3bb0347da369fa38d4d33733f365c7e0e066e3c`
**Scope:** repository architecture, game/runtime code, dependency set, security markers, CI and deployment targets. This log records work actually performed in this Agent Mode session; it does not imply an unattended eight-hour run.

## Repository architecture discovered

- **Application:** React 19 + TypeScript, TanStack Start/Router, Vite/Rolldown, Tailwind CSS 4 and Nitro.
- **Main entry:** `src/routes/index.tsx` -> `src/shadow/App.tsx`.
- **Gameplay:** Canvas 2D engine in `src/game/engine.ts`, renderer, campaign/procedural levels, A* pathfinding, pooled effects, audio and local save in `src/game/`.
- **UI:** React overlays and progression screens in `src/components/Overlays.tsx` and the main shell in `src/shadow/App.tsx`.
- **Server / optional capabilities:** Nitro middleware, Better Auth/PGLite/Kysely and supporting helpers in `server/` and `src/lib/`; auth/database are disabled by default for the shipped game.
- **Assets:** small PWA install assets and favicon in `public/`; no large raster game art/audio bundles are present.
- **Deployment:** Nitro Vercel default, with explicit Netlify and Cloudflare Pages build scripts/configuration. CI uses Node 22.
- **Repository inventory:** 200 tracked files at audit start; most are application source, scripts/tests, deployment configuration and retained `.grok/` project references. Three new game test/support files plus this audit log are included with this audit, for 204 tracked files after commit.

## Findings and disposition

### FIXED

1. **Unused dependency accumulation:** import/reference checks found 39 unused production dependencies (including the unused Radix component suite, form/chart/date packages, state/query/table helpers and transition utilities) and one unused dev dependency. Removed them safely; the installed clean dependency set changed from 423 packages to 298 (125 fewer installed packages). The application’s framework/runtime and actively imported packages remain.
2. **Save-data robustness:** `loadSave()` previously trusted most parsed localStorage fields after a shallow merge. Added a sanitizer for numeric bounds, booleans, known character/achievement IDs, upgrade levels, campaign progress, and high-score structure/size. Malformed records now fall back/normalize rather than entering game/UI state unchecked.
3. **Missing game-core coverage:** added focused tests for A* routing, wall/door visibility, corner behavior, walkable-target selection, and save-data normalization. These are now included in `npm test`.
4. **Modal accessibility/lifecycle:** shared modal shell now has dialog semantics, labelled/described content, initial focus, Escape-to-close, keyboard focus containment and focus restoration. Added visible keyboard focus styling; removed the mobile viewport’s `user-scalable=no` restriction.
5. **Timer cleanup:** pending chest-opening timeout is cancelled when its modal unmounts, preventing a delayed reward action after dismissal; the app clears its toast timeout on engine teardown.
6. **Startup portability:** `startup.sh` no longer assumes `/workspace` or stops an unrelated preview server. It derives the repository root from its own location, preserves a healthy dev server, and backgrounds the documented npm dev script if needed.
7. **Lockfile integrity:** after dependency cleanup, clean installation from the lockfile succeeded. No functional game mechanics were intentionally changed.

### VERIFIED

- `npm ci --no-audit --no-fund --registry=https://registry.npmjs.org/` — passed; 298 packages installed.
- `npm run typecheck` — passed.
- `npm run lint` — passed.
- `npm test` — passed: **197 script tests + 69 TypeScript/library/game tests = 266 passing, 0 failing**.
- `npm run check:auth` — passed; dev/build auth values agree that sign-in is off by default.
- `npm audit --audit-level=high` — **0 vulnerabilities reported**.
- Production build matrix passed after a clean install:
  - `npm run build` -> Vercel preset, `.vercel/output/config.json` and static output present.
  - `npm run build:netlify` -> `dist/` plus `.netlify/functions-internal/server/server.mjs` present.
  - `npm run build:cloudflare` -> `dist/_worker.js/index.js` and `dist/_routes.json` present.
- Local dev HTTP probes returned 200 for `/`, Vite client, the index route, main game app, engine, CSS and favicon; request with the Arena preview Host also returned 200.
- `startup.sh` syntax check passed and running it from `/tmp` against the already healthy app exited successfully without starting a second server.
- Source credential scan found no private-key block, `PREVIEW_CLIENT_SECRET` assignment, or high-confidence hardcoded secret in current source/config files.

### PARTIALLY VERIFIED / NOT VERIFIED

- **Browser interaction, screenshots, mobile visual inspection and end-to-end game flows:** not verified. The Playwright package is installed, but its Chromium executable is absent from this environment (`/home/user/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome`). Thus the repository’s screenshot-based Playwright smoke could not run; the successful HTTP probes are not a substitute for visual/E2E verification.
- **Production runtime hosting:** no Netlify/Cloudflare/Vercel deployment or platform credentials were available to verify a live deployment. All three build outputs were verified locally. A local Cloudflare Pages preview attempt exited because Wrangler did not expose its expected internal port before Nitro’s wait timeout; this is not evidence that the generated deployment bundle is invalid.
- **Interactive sign-in, remote database, P2P multiplayer and cross-device storage:** not exercised; auth/database are optional, disabled by default, and require operator credentials/services. No credentials were supplied or fabricated.
- **Performance:** bundle composition and gzip sizes were recorded; no device/browser benchmark or FPS/CPU profile was possible without a browser. Removed unused direct dependencies reduce the clean installation footprint; no unsupported claim of faster gameplay is made.

## Security finding requiring operator action

The current checked-out source no longer contains the preview OAuth secret and the fallback secret was removed from runtime configuration. However, the audit confirmed that the original uploaded ZIP blob in the ancestor commit `b3bb034` contains a `PREVIEW_CLIENT_SECRET` assignment. The archive was removed from the current tree, but Git history still retains the binary blob. **Rotate/revoke the associated OAuth credential before public use.** History was not rewritten or force-pushed; repository history cleanup must be coordinated separately because history rewriting was explicitly disallowed for this audit. Do not reintroduce that secret into source; use server-only deployment secrets as documented in `.env.example`.

## Optimization/deployment results

The final Vercel client build reported approximately:

- Main JS: 441.30 kB (139.26 kB gzip)
- Route JS: 173.08 kB (50.35 kB gzip)
- CSS: 49.28 kB (9.45 kB gzip)

These are measurements, not claims of a before/after bundle-size reduction. Vite/Rolldown emits separate route and main JS chunks; platform build output includes hashed static assets. Netlify settings are `npm run build:netlify`, publish `dist`, Node 22. Cloudflare Pages settings are `npm run build:cloudflare`, output `dist`, repository root; generated Wrangler config enables `nodejs_compat`.

## Progress and continuation plan

- [x] Inventory architecture, scripts, dependencies, assets and target configuration.
- [x] Audit vulnerable/unused dependencies; clean unused direct packages and confirm zero npm audit advisories.
- [x] Review and improve pathfinding/save-data tests, modal keyboard behavior, async timer cleanup, mobile zoom accessibility and startup script portability.
- [x] Run clean install, typecheck, lint, complete unit suite, auth invariant, audit and all three production builds.
- [x] Run local route/asset HTTP probes; record browser binary limitation.
- [x] Committed and pushed the audit changes to the existing active branch; remote head verification is recorded in the final report.
- [ ] Operator: rotate the historical OAuth credential. If public release is intended, coordinate a repository-history purge after rotation; no history rewrite was performed here.
- [ ] When a browser is available, run `scripts/browser-smoke.mjs` and exercise play/tutorial, pause/resume, mission completion, local-save reload, chest cancellation, modal keyboard navigation and 390×844 overflow/touch behavior.

This was a bounded Agent Mode session, not a continuous overnight process. Continue the remaining items rather than inferring work beyond the recorded checks.
