# herdr-common

Standalone **Bomb Run** Herdr community mod (`herdr-mod`) **and** shared layout/mod engine, sync CLI, and regression test suite for themed Herdr packs (`herdr-doomsday-heroes`, `herdr-star-wars`, `herdr-harry-potter`, and future themes).

## Standalone Mod: Bomb Run (`mods/bomb-run/`)

This repository is also directly publishable to Herdr's **Community Mods** tab (topic `herdr-mod`, no `layouts/` folder):

- **[RECIPE.md](RECIPE.md)** — Herdr mod recipe brief
- **[AGENT.md](AGENT.md)** — Guide for agents & layout authors on overriding Bomb Run's sprites, cast, decks, palette, and labels from any layout
- **[preview.png](preview.png)** — Illustrated pixel-art preview
- **[keys.json](keys.json)** — Optional `Ctrl+Shift+G` shortcut snippet (`mod.open:bomb-run`)
- **[mods/bomb-run/](mods/bomb-run/)** — Complete standalone mod with 8 default pixel-art characters, 8 decks, sizzling bombs, plasma blasts, and runtime skin override support

Install standalone into `~/.config/herdr-app` by copying `mods/bomb-run/` and optionally merging `keys.json`, or ask your Herdr agent to add this mod from `RECIPE.md`.

## Shared Pack Engine & Sync CLI

Herdr runs every mod inside its own directory sandbox, and each theme repository stays directly installable via `./install.sh` with zero external runtime dependencies.

`herdr-common` keeps **100% of the shared logic in one place**:

- Standalone **`mods/bomb-run/`** arcade engine + default pixel art (synced verbatim into every pack)
- All 6 shared theme mod engines (`agents`, `alerts`, `arena`, `status`, `systems`, `tabs`) — where `<prefix>-tabs` registers the pack's Bomb Run skin override (`mods/<prefix>-tabs/bomb-run-override.{js,json}` + `mods/<prefix>-tabs/arcade/`)
- `layouts/<layout>.json` layout template wiring `"mod": "bomb-run"` with `"override"` props
- `install.sh` POSIX-safe installer template
- Comprehensive ~90-test regression suite covering standalone Bomb Run, overrides, themes, contrast, sprites, arena, mini-battles, arcade mechanics, notifications, docs, installer, and sync drift

Each theme repository only defines its own:

- **`pack.config.mjs`** — characters, labels, weapons, quotes, presets, locations, arcade decks/buffs/ranks, and theme metadata
- **`themes/*.json`** — light & dark palettes
- **`backgrounds/**`** — cockpit / realm backdrops
- **`mods/*/sprites/**`, `mods/*-tabs/arcade/**`, location emblems & icons** — sprites and vector artwork
- **`tools/build-*.py`** — theme-specific artwork generators
- **`README.md`, `RECIPE.md`, `preview.png`, `docs/`** — theme documentation & illustrations

## Commands

```sh
# Run herdr-common + standalone Bomb Run tests
npm test

# Rebuild default Bomb Run pixel art and preview.png
npm run build:art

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
