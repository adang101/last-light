# Last Horizon

Sci-fi survival as an installable web game: a hex colony builder, XCOM-style squad tactics and
real-time-with-pause ship combat, while staying hidden from the Harvesters. The playable slices today are
the M2 colony and the M1 battle: a squad of six soldier classes pushes through a large fogged map against the
Grid, the automated defenses of an extinct precursor race, with
exploration, cover, overwatch and hit-chance previews, drawn as faceted, blocky, gritty-resistance
placeholder art that is pre-rendered from 3D models. Names (Last Horizon, the Grid,
Meridian, Cinder, Wren) are placeholders that live in the string table. The design source of truth
is [`docs/design-bible.md`](docs/design-bible.md).

Stack: Vite, TypeScript (strict), Phaser 4, `intl-messageformat`, Vitest, optional Supabase.

## Run

```sh
npm install
npm run dev        # dev server
npm test           # vitest
npm run typecheck && npm run lint
npm run balance    # plays full M1 battles with a crude and a tactical bot (200 seeds; BALANCE_SEEDS, BALANCE_BOT), prints win%, timeouts, losses, turn counts
npm run build && npm run preview
```

Copy `.env.example` to `.env` to enable Supabase (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`).
Without both, the game uses `LocalBackend` (localStorage). Builds use base `/last-light/` for
GitHub Pages; override with `VITE_BASE`.

## Structure

| Path                 | Purpose                                                                                                                                                                                                                                                                    |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/game/`          | Phaser client: `main.ts`, `scenes/` (Boot, Title), `battle/` (BattleScene, IsoRenderer, HUD, EventPlayer, iso math), `ui/`                                                                                                                                                 |
| `src/game/art3d/`    | 3D pre-render pipeline: Three.js models (`models/`), materials, lighting and bake code; sprites, board and title art are baked once to canvases and cached (bump `ART_VERSION` in `cache.ts` when models or lighting change). `art-lab.html` is a dev contact-sheet viewer |
| `src/game/art/`      | 2D canvas fallback art (`?art=2d`, or when WebGL baking fails)                                                                                                                                                                                                             |
| `src/shared/`        | Pure TypeScript rules and types, no Phaser or DOM (will also run in edge functions); seeded `Rng`                                                                                                                                                                          |
| `src/shared/battle/` | M1 battle rules engine: `createBattle`, `applyAction`, `previewShot`, fog of war and exploration, AI, events, saves (no Phaser)                                                                                                                                            |
| `src/data/`          | Typed game data (classes, ranks, weapons, armor, enemies, bosses); text is string keys only                                                                                                                                                                                |
| `src/i18n/`          | `t()`, `setLocale()`, `onLocaleChange()`, `en.json`, runtime pseudo-locale `en-XA`                                                                                                                                                                                         |
| `src/services/`      | `Backend` interface, `LocalBackend`, `SupabaseBackend` skeleton                                                                                                                                                                                                            |
| `public/`            | PWA manifest, icons, minimal service worker                                                                                                                                                                                                                                |
| `tests/`             | Rng, i18n, data integrity, backend, and a hard-coded-text scan of `src/game`                                                                                                                                                                                               |

### Art pipeline

At boot the 3D models (soldiers, Vael, cover, terrain, title key art) are rendered offscreen with Three.js
into sprite atlases and ground chunks, cached in IndexedDB per art version, map and quality tier, and then
drawn by Phaser as plain images. The first boot takes a few seconds while this bake runs; the Start button
is inactive until it finishes. Dev query params: `?seed=N`, `?art=2d`, `?autoquality=0`.

### Balance bands

`tests/battle/balance.test.ts` keeps outcomes inside loose bands over fixed seeds: a crude greedy bot almost
never wins (at most 20%), a tactical bot wins roughly 20 to 55% of the time at real cost (soldiers hurt or
dead in most wins), and median battle length stays between 15 and 33 turns without stalling into the turn cap.
`npm run balance` prints the same numbers for tuning. Change rules or data and re-run it before committing.

Rule: every word on screen comes from a string key. Add text to `src/i18n/locales/en.json`.

## Milestones

- M0 Foundations: done (this build)
- M1 Battle prototype: playable (Start on the title screen; Continue resumes the start-of-turn autosave)
- M2 to M7: see the production plan in the design bible
