# Game and share assets

The game art and its web metadata are part of the app. Keep the files in their current public paths so the Vite build and the installed-app middleware can serve them.

## Current assets

- `public/og.jpg` — Shadow Hunter's 1200 × 630 share card.
- `public/x-banner.jpg` — 1200 × 264 game-card banner.
- `public/favicon.svg` — browser tab icon.
- `public/__grok/icon-180.png`, `public/__grok/install/styles.css`, and the four SVGs under `public/__grok/install/assets/homescreen/` — the checked-in install-page icon, styles, and small interface icons.
- `src/lib/og/site.json` — title, game-card type, and share-image metadata.

`server/middleware/grok-pwa.ts` serves `/__grok/manifest.webmanifest` and the iOS install page (`/?install=1&platform=ios`) in production. `scripts/grok-pwa-plugin.mjs` provides the corresponding development/preview routes. Keep `serverDir: "./server"` and `grokPwaPlugin()` wired in `vite.config.ts`.

## Checks and safe asset updates

Run the game-specific asset check after changing a card or its metadata:

```sh
node scripts/brand-check.mjs --game
```

The check requires a custom card, `type: "x:game"` in `src/lib/og/site.json`, and a game banner; it also warns when either image is larger than 600 KB.

When replacing an image, write the finished file outside `public/` first, then atomically hand it over. `.grok/` is ignored local scratch space and shares the repository filesystem:

```sh
node scripts/write-atomic.mjs .grok/og.jpg.tmp public/og.jpg
node scripts/write-atomic.mjs .grok/x-banner.jpg.tmp public/x-banner.jpg
node scripts/write-atomic.mjs .grok/site.json.tmp src/lib/og/site.json
```

Never stage a temporary image inside `public/`: Vite copies that directory into the deployable output. Confirm the generated result still passes `npm run check:brand` and the relevant production build after edits.
