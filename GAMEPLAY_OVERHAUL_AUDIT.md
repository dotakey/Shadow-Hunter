# Shadow Hunter Gameplay Overhaul — Repository Audit

## Scope and current architecture

Repository inventory: 200+ tracked files across application code, scripts/tests, deployment configuration, migrations, public install assets, and retained project references. The game-specific review covered the engine, renderer, data/types, campaign definitions, audio, save/progression, React app shell, UI overlays, build scripts, and CI workflow.

- Runtime: React 19 + TypeScript + TanStack Start/Router + Vite/Rolldown + Tailwind 4 + Nitro.
- Entry path: `src/routes/index.tsx` -> `src/shadow/App.tsx`.
- Actual game: custom Canvas 2D isometric renderer and simulation in `src/game/engine.ts` and `src/game/renderer.ts`.
- Navigation: grid-based A* pathfinding in `src/game/pathfinding.ts`.
- Content: campaign layouts in `src/game/levels.ts`; biome, character, reward, and achievement data in `src/game/data.ts`.
- Effects: pooled projectiles/particles/pickups in `src/game/pools.ts`.
- Audio: procedural Web Audio synthesis in `src/game/audio.ts`; no shipped region-specific soundtrack or large SFX library.
- UI: React menu/HUD/modals in `src/shadow/App.tsx` and `src/components/Overlays.tsx`.
- Persistence: browser local storage in `src/game/storage.ts` with normalization in `src/game/save-data.ts`.
- Optional auth/database/multiplayer scaffolding exists, but is not core to the offline game loop.
- Existing CI runs Node 22 install, typecheck, lint, unit tests, and Vercel/Netlify/Cloudflare production builds.

## Gameplay findings

### Systems worth preserving

- Stable fixed-step canvas loop with visibility/pause handling.
- Isometric depth sorting, tile collision, line-of-sight and A* navigation.
- Five existing enemy archetypes: scout, sentry, hunter, heavy, drone.
- Existing stealth states: patrol, suspicious, alert, search and stunned.
- Existing cover, vents, doors, terminals, keycards, extraction, enemy telegraphs and projectile hazards.
- Ten existing operatives, each with authored palette/silhouette parameters and one of five ability families.
- Existing combo scoring, rewards, local progression, achievements, daily rewards, chests and endless mode.
- Existing responsive canvas sizing and touch pathfinding.

### Main design gaps

1. The core loop is mostly tap-to-move stealth routing and automatic proximity takedowns. It has no deliberate attack input, stamina/attack recovery loop, or player dodge action.
2. Enemy variety is primarily patrol/vision/fire-rate tuning. There is no common combat health/damage contract for melee encounters, no dedicated shield/ranged/ambush behavior families beyond current sentry/heavy/drone variants, and no boss framework.
3. The current source campaign contains 12 missions and five technology-themed biomes, not the requested five dark-fantasy regions. The six additional missions exist only in the separate open PR #8 branch, not in `main`.
4. Character data has ten operatives, but abilities are variants of five shared ability implementations. The project has no weapon inventory, equipment slots, or character-specific light/heavy attack movesets.
5. There is no explicit boss phase/state machine, boss reward pipeline, skill tree, difficulty selection, or campaign-region map.
6. Environments are primarily procedural canvas geometry and palette-driven tile rendering. There are no authored character sprite sheets, environment art packs, or region-specific music assets in the current public asset tree.
7. Existing rewards and achievements are functional progression features, but there is no XP/leveling contract tied to combat mastery or replay objectives.
8. Current UI is a tactical field-office/HUD design; it needs a coherent action-adventure information hierarchy if the gameplay direction changes.

## Previous pull requests / deployment status

- PR #7 changes stealth detection and enemy pacing. It remains separate from this redesign branch.
- PR #8 adds campaign levels 13–18 and save/selector updates. Its GitHub Actions CI run completed successfully, but the Cloudflare bot reported the preview deployment as failed/not deployed. It is not merged and is not included in this branch.
- This redesign branch starts from `main` and does not silently absorb either open PR.

## First implemented vertical slice on this branch

- Added light and heavy melee attack commands with distinct range, arc, damage, recovery, and knockback tuning.
- Added enemy health by archetype, brief stagger windows, and visible health bars after an enemy is damaged.
- Added a directional dodge with a short invulnerability window, afterimages, and cooldown.
- Added keyboard controls: J = light attack, K = heavy attack, L or X = dodge. Existing WASD/arrows, tap-to-move, Space/Shift ability, P/Escape pause and R restart remain.
- Added touch-friendly HUD buttons for Light, Heavy, Dodge, and the existing character ability.
- Extracted combat tuning and attack-arc geometry into `src/game/combat.ts` and added focused unit tests.

This is the first gameplay slice, not the completed AAA redesign. Bosses, weapon/armor systems, the five-region campaign, region art/audio, character-specific movesets, difficulty settings, and full UI overhaul remain planned work.

## Staged implementation plan

### Stage 1 — Combat foundation (current branch)
- Light/heavy attacks, directional dodge, enemy health/stagger, readable hit feedback.
- Unit coverage for attack profiles and attack-arc edge cases.
- Preserve stealth routing, takedowns, abilities, existing progression and touch movement.

### Stage 2 — Enemy combat behaviors
- Separate shield guard, ranged caster/archer, ambusher, bruiser and elite behavior contracts.
- Telegraph windows, guard breaks, flanking and stagger resistance.
- Add deterministic AI tests before tuning encounter difficulty.

### Stage 3 — Character identity and loadouts
- Map the requested six archetypes onto genuinely distinct silhouettes, weapon profiles, attack timing and ability kits.
- Add weapon categories and a small, functional equipment/loadout loop before expanding content.
- Avoid fake unlock buttons or stat-only cosmetic variants.

### Stage 4 — Regions, campaign and bosses
- Build five region themes with three standard encounters, one elite encounter and one boss encounter per region.
- Add boss phases, telegraphed patterns, arena mechanics and deterministic victory/reward transitions.
- Add secrets and optional challenge routes only when they have functional reward logic.

### Stage 5 — Visual/audio identity
- Build distinct canvas-rendered environment sets and character animation profiles first; add authored assets only with verified licensing and consistent production quality.
- Add region ambience and combat sound layers with pooling and mobile-safe audio lifecycle.
- Keep visual effects readable and avoid excessive full-screen effects.

### Stage 6 — Progression and UI
- Add XP/skill progression, gear inventory, mission briefings, campaign map and replay goals.
- Redesign menu/HUD/pause/results as one coherent system; every control must be wired to real state.

### Stage 7 — Hardening and release checks
- Run unit tests, typecheck, lint and all three production builds.
- Run browser control flows and mobile viewport/touch checks where a browser runtime is available.
- Record actual limitations; do not claim FPS or device performance without profiling.

## Verification boundaries

The GitHub integration can edit files and inspect GitHub CI/deployment comments, but it does not provide a local browser session or physical mobile device. The new branch must pass CI and a real preview playtest before merge. No changes have been made directly to `main`.
