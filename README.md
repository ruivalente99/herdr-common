# herdr-common

Shared engine, sync CLI, and regression test suite for themed Herdr workspace packs (`herdr-doomsday-heroes`, `herdr-star-wars`, `herdr-harry-potter`, and future themes).

## Why this exists

Herdr runs every mod inside its own directory sandbox (imports outside a mod's folder are rejected by `herdr-app check`), and each theme repository must remain directly installable via `./install.sh` with zero external runtime dependencies.

`herdr-common` keeps **100% of the shared logic in one place**:

- All 7 mod engines (`agents`, `alerts`, `arena`, `arcade`, `status`, `systems`, `tabs`)
- `layouts/<layout>.json` layout template
- `install.sh` POSIX-safe installer template
- Comprehensive ~90-test regression suite covering themes, contrast, sprites, arena, mini-battles, arcade mechanics, notifications, docs, installer, and sync drift

Each theme repository only defines its own:

- **`pack.config.mjs`** — characters, labels, weapons, quotes, presets, locations, arcade decks/buffs/ranks, and theme metadata
- **`themes/*.json`** — light & dark palettes
- **`backgrounds/**`** — cockpit / realm backdrops
- **`mods/*/sprites/**`, `mods/*/art/**`, location emblems & icons** — sprites and vector artwork
- **`tools/build-*.py`** — theme-specific artwork generators
- **`README.md`, `RECIPE.md`, `preview.png`, `docs/`** — theme documentation & illustrations

## Commands

```sh
# Sync a single pack from herdr-common + its pack.config.mjs
node bin/herdr-pack.mjs sync ../herdr-doomsday-heroes

# Sync all sibling repos containing pack.config.mjs
npm run sync:all

# Verify zero drift across all packs
npm run check:all

# Run the full shared test suite across all packs
npm run test:all

# Validate all mods across all packs with `herdr-app check`
npm run validate:all
```

Inside any theme repo:

```sh
npm run sync        # re-sync from ../herdr-common
npm run check:sync  # verify no drifted generated files
npm test            # run the full test suite
```

## Creating a new theme pack

1. Create a new repo with `pack.config.mjs`, `themes/{light,dark}.json`, your sprites/backgrounds, `package.json`, `tools/sync.mjs`, and `tools/pack.test.mjs`.
2. Run `npm run sync` — all 7 mods, `layouts/<name>.json`, and `install.sh` are generated automatically.
3. Run `npm test` and `herdr-app check mods/*`.
