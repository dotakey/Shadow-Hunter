# Shadow Hunter

Tactical stealth game set in a dark stone courtyard at dusk. Guide a hooded operative through campaign missions, procedural variants, and endless floors. Collect chests, upgrade characters, unlock achievements, and climb the high-score tables.

**Developed by Rajvxr.**

## Features

- Canvas-based stealth gameplay with pathfinding, cover, and detection
- Campaign levels plus procedural remixes and endless mode
- Character roster with upgrade paths
- Daily rewards, free chests, and achievement system
- Local save persistence
- Responsive layout and PWA-ready shell
- Optional multiplayer scaffolding (P2P)

## How to play

Choose a mission and guide the operative through the level while avoiding guard detection. Reach mission objectives and extraction; use cover and character abilities to survive. Progress, unlocks, and other supported save data are stored locally in the browser by default.

- **Move:** tap or click a destination to pathfind there, or hold **WASD** / the **arrow keys** for direct movement. Touch users can drag on the play area to steer.
- **Use your ability:** press **Space** or **Shift**, or use the on-screen ability button.
- **Pause / resume:** press **P** or **Escape**, or use the in-game controls.
- **Quick restart:** press **R**.
- **Silent takedown:** tap or click a guard to route toward them; approach from behind for a takedown.

## Technology stack

- **Frontend**: React 19, TypeScript, TanStack Router / Start
- **Styling**: Tailwind CSS 4
- **Build**: Vite (Rolldown), Nitro
- **Audio / game loop**: Custom engine in `src/game/`
- **Auth / data** (optional): better-auth, PGLite / Neon-ready paths (disabled by default in this build)

## Requirements

- Node.js 22+
- npm 10+

## Installation

```bash
git clone https://github.com/dotakey/Shadow-Hunter.git
cd Shadow-Hunter
npm install
```

## Local development

```bash
npm run dev
```

The app serves on `http://0.0.0.0:8080` (or the host/port configured by the environment).

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Development server |
| `npm run build` | Production build + migrate |
| `npm run preview` | Preview production build |
| `npm run typecheck` | TypeScript check (`tsc --noEmit`) |
| `npm run lint` | ESLint |
| `npm test` | Unit tests (scripts + selected lib tests) |
| `npm run format` | Prettier |

## Production build

```bash
npm run build
```

The default `npm run build` uses Nitro's Vercel preset and emits `.vercel/output/` (static files in `.vercel/output/static/`, server function in `.vercel/output/functions/`). Choose a platform-specific script for deployment so middleware and server routes are retained instead of deploying only a static SPA.

## Netlify deployment

The checked-in `netlify.toml` sets the actual platform build configuration:

- Build command: `npm run build:netlify`
- Publish directory: `dist`
- Node.js: 22

Nitro's Netlify preset emits the server handler and platform routing metadata alongside static assets. Do not add a blanket SPA rewrite; it can bypass server routes. The default offline/local-save build needs no secrets. If enabling auth or a remote database, configure the required secrets in Netlify's environment settings only.

## Cloudflare Pages deployment

Use these values in the Cloudflare Pages project settings:

- Build command: `npm run build:cloudflare`
- Build output directory: `dist`
- Root directory: repository root
- Runtime compatibility: enable `nodejs_compat` if prompted by the generated Wrangler configuration

The `cloudflare-pages` Nitro preset builds the Pages `_worker.js` entry plus static assets and routing metadata in `dist/`. Do not deploy `.vercel/output` to Cloudflare Pages. The default offline/local-save build needs no secrets; add any auth/database values only as Cloudflare secrets/variables if those optional services are enabled.

## Environment configuration

Auth and remote database are **off** by default (see `.grok/app-env.json` / `VITE_AUTH_ENABLED`).

For local overrides, copy `.env.example` to `.env` (gitignored) and fill only the values needed for your setup. Never commit real credentials. The shipped auth flag is also controlled by `.grok/app-env.json`; enabling auth additionally requires the documented provider/database settings in the deployment environment.

## Android / mobile

This project is a web (and PWA-capable) application. There is **no native Android (Capacitor/Cordova/React Native/Flutter) project** in the repository.

To ship as an Android APK:

1. Wrap the production web build with Capacitor or a trusted WebView shell, **or**
2. Use a trusted PWA-to-APK service after deploying the site.

Package ID, splash, and store metadata should use:

- App name: **Shadow Hunter**
- Developer: **Rajvxr**

## Screenshots

Place gameplay screenshots in `screenshots/` and link them here once captured.

## Troubleshooting

- **Native binding / Rolldown errors on install**: use a supported Node 22 platform and rerun `npm ci`; keep the lockfile so installs remain reproducible.
- **Build skips DB migrate**: expected when `DATABASE_URL` is unset; PGLite fallback handles local schema.
- **Grok / preview scaffolding**: internal `.grok/`, `scripts/grok-pwa-*`, and `public/__grok/` support the original App Builder environment. They are retained for compatibility; user-facing promotional branding has been reduced where practical.

## Security notes

- OAuth credentials are read from server-only environment variables; no client secret is baked into source or build output.
- `.env*` files are gitignored.
- GitHub Actions uses least-privilege `contents: read`.
- A preview OAuth client secret was present in the originally uploaded archive. It has been removed from the working tree, but the upload commit remains in Git history; rotate that credential and purge the historical blob before treating the repository as safe for public use.

## License

All rights reserved unless otherwise stated by the developer.

---

**Developed by Rajvxr.**
