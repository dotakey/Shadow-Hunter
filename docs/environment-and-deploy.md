# Environment and deployment

No provider credentials or database URL are checked in. `.env.example` lists the environment variable names with commented placeholders only; `.env`, `.env.local`, and other `.env.*` files are ignored by Git. Use the hosting provider's secret store for deployment credentials. Values prefixed with `VITE_` are build-time/browser-visible and must never contain secrets.

## Vercel (current default)

`vite.config.ts` keeps Nitro's Vercel preset as the default. `vercel.json` runs `npm ci --omit=dev --no-audit --no-fund`; that install mode and a fresh default Vercel build were verified with the pinned Node/npm toolchain. Build/runtime packages currently needed by the build are in `dependencies`, so do not move them to `devDependencies` without rechecking the Vercel install command. This is a local build verification, not a live Vercel deployment.

## Netlify

`netlify.toml` targets the Nitro Netlify preset while preserving the existing Vercel default:

- Build command: `npm run build`
- Nitro preset: `netlify` (`NITRO_PRESET=netlify`)
- Static publish directory: `dist`
- Node: `22.22.3`
- Nitro generates its internal server function under `.netlify/functions-internal`; do not set that same directory again as a user functions source.

The config also builds with `VITE_AUTH_ENABLED=false` and disables the Grok extension script (`VITE_GROK_EXTENSIONS=0`). The game itself needs no account or server database. The generated Nitro function handles Start routes and PWA middleware; its `server/server.mjs` declares the `/*` function path with `preferStatic`, while static files are published from `dist`. Nitro's `_redirects` file is empty unless explicit redirect rules are added. Do not add a blanket `/* /index.html 200` rule: it can shadow the server function and real asset responses.

The Netlify settings are configuration only. No site ID, token, domain, deployment secret, or live deploy is included here. Before publishing, connect the repository in Netlify and confirm the build log, generated internal function route configuration, any `_redirects`/`_headers` rules, and the app on the resulting deploy URL. Also verify `/`, `/og.jpg`, `/x-banner.jpg`, `/__grok/manifest.webmanifest`, and `/?install=1&platform=ios` on the actual deploy.

**Multiplayer is not deployment-ready:** `src/lib/multiplayer/p2p.ts` polls and posts to `/api/rtc`, but this repository currently has no server route or signaling relay at that path; the built Netlify handler returns the normal app 404 for `/api/rtc`. The Netlify preset does route requests to the server function, but it does not supply that missing relay. Implement or explicitly route a compatible signaling service before claiming multiplayer works on Netlify.

For a local Netlify-targeted build on a POSIX shell, then smoke-test the generated function, static assets, and PWA routes:

```sh
NITRO_PRESET=netlify VITE_AUTH_ENABLED=false VITE_GROK_EXTENSIONS=0 npm run build
npm run check:netlify
```

Netlify reads the same values from `netlify.toml`. The ordinary `npm run build` retains the Vercel preset unless `NITRO_PRESET` is explicitly set. The smoke test also reports that `/api/rtc` is currently a 404; see the multiplayer note above.

## Variables actually used by the app

### Browser/build-time configuration

| Variable | Purpose |
| --- | --- |
| `VITE_AUTH_ENABLED` | Only the literal `true` opts into sign-in UI/auth checks; unset or another value keeps auth off. Netlify builds default to `false`. |
| `VITE_STUN_URLS` | Optional comma-separated WebRTC STUN URLs. Without it the client uses its built-in public STUN defaults. |
| `VITE_PUBLIC_HOSTNAME` | Optional public host override for generated share metadata. Leave unset on Netlify unless the incoming public host needs an override. |
| `VITE_GROK_EXTENSIONS` | Controls injection of the Grok-specific extension script; `0` disables it. Netlify builds set it to `0`. |
| `VITE_PROJECT_ID` | Optional Grok project metadata for the extension integration. Not needed on a plain Netlify deployment. |
| `VITE_OG_SERVICE_URL` | Optional override for the placeholder Open Graph card service; the current game ships a custom card. |
| `X_CREATOR`, `X_CREATOR_ID` | Optional creator metadata used by the share-head injector. |

### Server-only configuration

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Optional Postgres connection string. Without it, the database helper uses in-memory PGLite; that is not durable storage across process restarts or serverless instances. The current game saves player progress in browser `localStorage`, not this database. |
| `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET` | Better Auth's public origin and stable signing secret when deliberately enabling deployed authentication. Keep both server-only. |
| `GROK_AUTH_ISSUER`, `GROK_AUTH_CLIENT_ID`, `GROK_AUTH_CLIENT_SECRET` | Grok auth-broker configuration. The issuer has a code default; the client ID and secret must be supplied by the operator. No OAuth client secret is embedded in this repository. |
| `GROK_PROJECT_ID`, `GROK_GATE_ORIGIN` | Optional Grok gate identity configuration/issuer override. Not needed for a plain Netlify deployment. |
| `GROK_CONNECTORS_URL` | Optional explicit base URL for the Grok connectors service; otherwise the code only infers it for its known Grok hostnames. |
| `GROK_CONNECTOR_ACCESS_TOKEN` | Local/non-production fallback only; the code deliberately ignores this environment fallback in production. Do not configure it as a production secret. |

Authentication and connector integrations are platform-specific and are not configured by the Netlify file. Enabling auth requires an explicit `VITE_AUTH_ENABLED=true` build/runtime setting, compatible broker credentials, a stable Better Auth secret, and persistent Postgres configuration. The auth schema currently lives under `migrations/auth/`; migration runners read only `.sql` files directly under `migrations/`, so that nested schema is not applied automatically. Review and apply schema changes deliberately before enabling auth. The default Netlify configuration leaves auth off.

## Database migration behavior

`npm run build` runs `npm run db:migrate` after the Vite/Nitro build. The migrator skips when `DATABASE_URL` is absent and only reads top-level `migrations/*.sql` files. If a `DATABASE_URL` is added to a build environment later, this build step can apply any pending top-level migrations; use separate database credentials/contexts for deploy previews and production. The checked-in `migrations/auth/` directory is not part of that automatic migration set.
