# Last Light

Colony management plus XCOM-style tactics, as an installable web game. Names (Last Light, Vael,
Meridian, Cinder, Wren) are placeholders that live in the string table. The design source of truth
is [`docs/design-bible.md`](docs/design-bible.md).

Stack: Vite, TypeScript (strict), Phaser 4, `intl-messageformat`, Vitest, optional Supabase.

## Run

```sh
npm install
npm run dev        # dev server
npm test           # vitest
npm run typecheck && npm run lint
npm run balance    # plays M1 battles with a crude and a tactical bot over 200 seeds, prints win/loss table
npm run build && npm run preview
```

Copy `.env.example` to `.env` to enable Supabase (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`).
Without both, the game uses `LocalBackend` (localStorage). Builds use base `/last-light/` for
GitHub Pages; override with `VITE_BASE`.

## Structure

| Path                 | Purpose                                                                                                                    |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `src/game/`          | Phaser client: `main.ts`, `scenes/` (Boot, Title), `battle/` (BattleScene, IsoRenderer, HUD, EventPlayer, iso math), `ui/` |
| `src/shared/`        | Pure TypeScript rules and types, no Phaser or DOM (will also run in edge functions); seeded `Rng`                          |
| `src/shared/battle/` | M1 battle rules engine: `createBattle`, `applyAction`, `previewShot`, events, saves (no Phaser)                            |
| `src/data/`          | Typed game data (classes, ranks, weapons, armor, enemies, bosses); text is string keys only                                |
| `src/i18n/`          | `t()`, `setLocale()`, `onLocaleChange()`, `en.json`, runtime pseudo-locale `en-XA`                                         |
| `src/services/`      | `Backend` interface, `LocalBackend`, `SupabaseBackend` skeleton                                                            |
| `public/`            | PWA manifest, icons, minimal service worker                                                                                |
| `tests/`             | Rng, i18n, data integrity, backend, and a hard-coded-text scan of `src/game`                                               |

Rule: every word on screen comes from a string key. Add text to `src/i18n/locales/en.json`.

## Milestones

- M0 Foundations: done (this build)
- M1 Battle prototype: playable (Start on the title screen; Continue resumes the start-of-turn autosave)
- M2 to M7: see the production plan in the design bible
