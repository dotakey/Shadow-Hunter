# Shadow Hunter

Shadow Hunter is a browser-based, isometric stealth game. Move through hand-authored campaign missions or procedural runs, avoid patrols, complete mission objectives, and extract. Progress, upgrades, achievements, audio preferences, and high scores are saved in the current browser with `localStorage`.

## Stack and layout

- React, TypeScript, TanStack Start, Vite, and Tailwind CSS.
- The game renderer and simulation live in `src/game/`; the React game shell and overlays are in `src/shadow/` and `src/components/`.
- `public/` contains the favicon, share cards, and install-page artwork. The PWA/share metadata middleware is in `server/` and `scripts/`.
- Optional auth/database and Grok gate/connectors integrations live under `src/lib/`. They are not required to play the game.

## Requirements

Use Node.js `22.22.3` (see `.nvmrc`; Node `>=22.12.0` is required) and npm `10.9.8` or a compatible npm release.

```sh
npm ci
npm run dev
```

The Vite development server listens on port `8080`. Useful checks:

```sh
npm run typecheck
npm run lint
npm test
npm run check:brand
npm run build
```

`npm run build` uses the existing Vercel Nitro preset by default and then runs the migration runner. Set `NITRO_PRESET=netlify` to build with Nitro's Netlify preset instead; the checked-in `netlify.toml` supplies the publish directory and preset, while Nitro generates its internal function routing. The build skips database migrations when `DATABASE_URL` is unset. See [deployment and environment configuration](docs/environment-and-deploy.md) before configuring a database or authentication.

## Development notes

- Keep the campaign, local save format, public game assets, and PWA middleware intact when changing the build configuration.
- The default game requires no accounts, database, API key, or deployment secret.
- Do not add a license file or make reuse/licensing assumptions without confirmation from the rights holder. No license is currently specified in this repository.
