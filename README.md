# herdr-common

Four standalone Herdr Community Mods (`herdr-mod`) **plus** the shared layout/mod engine, sync CLI, and regression test suite powering themed Herdr packs (`herdr-doomsday-heroes`, `herdr-star-wars`, `herdr-harry-potter`, and future themes).

---

## Standalone Mods (Herdr Gallery `herdr-mod`)

Each mod lives in its own self-contained top-level folder (`bomb-run/`, `doom-scroll/`, `usage-radar/`, and `agent-tuner/`) following the Herdr Gallery multi-mod layout — ready to install directly into `~/.config/herdr-app` or discover from `herdr.dev/mods`.

### 1. Bomb Run — [`bomb-run/`](bomb-run/)

![Bomb Run](bomb-run/preview.png)

A standalone Bomberman-style pixel-art arcade mini-game for Herdr (`Ctrl+Shift+G` or Command Palette → **Bomb Run**). Ships with an original 8-character pixel-art cast, 8 arcade decks, chain-reaction bombs, Nova/Echo/Line payloads, per-agent XP & rank progression, optional **Thinking only** mode, and a live skin override system for any Herdr layout.

- **Recipe & Docs:** [`bomb-run/RECIPE.md`](bomb-run/RECIPE.md) · [`bomb-run/AGENT.md`](bomb-run/AGENT.md) (override guide)
- **Shortcut:** [`bomb-run/keys.json`](bomb-run/keys.json) (`Ctrl+Shift+G`)
- **Mod source:** [`bomb-run/mods/bomb-run/`](bomb-run/mods/bomb-run/)

```sh
# Install Bomb Run standalone into Herdr
cp -R bomb-run/mods/bomb-run ~/.config/herdr-app/mods/bomb-run
herdr-app check ~/.config/herdr-app/mods/bomb-run
```

---

### 2. Doom Scroll — [`doom-scroll/`](doom-scroll/)

![Doom Scroll](doom-scroll/preview.png)

An agent-gated vertical short-video companion for Herdr (**TikTok**, **Instagram Reels**, and **YouTube Shorts** — `Ctrl+Shift+D` or Command Palette → **Doom Scroll**). Unlocks **strictly while an AI agent is actively working**, pauses and hides the instant the agent finishes or blocks for permission, supports connected in-app sign-in with automatic session detection, playback speed (`1×`–`2×`), auto-advance, and daily watch quotas.

- **Recipe & Docs:** [`doom-scroll/RECIPE.md`](doom-scroll/RECIPE.md)
- **Shortcut:** [`doom-scroll/keys.json`](doom-scroll/keys.json) (`Ctrl+Shift+D`)
- **Mod source:** [`doom-scroll/mods/doom-scroll/`](doom-scroll/mods/doom-scroll/)

```sh
# Install Doom Scroll standalone into Herdr
cp -R doom-scroll/mods/doom-scroll ~/.config/herdr-app/mods/doom-scroll
herdr-app check ~/.config/herdr-app/mods/doom-scroll
```

> Or simply point your Herdr agent at [`bomb-run/RECIPE.md`](bomb-run/RECIPE.md), [`doom-scroll/RECIPE.md`](doom-scroll/RECIPE.md), [`usage-radar/RECIPE.md`](usage-radar/RECIPE.md), or [`agent-tuner/RECIPE.md`](agent-tuner/RECIPE.md) to install and optionally dock any mod into your active layout.

---

### 3. Usage Radar — [`usage-radar/`](usage-radar/)

![Usage Radar](usage-radar/preview.png)

A zero-API-key spend & token analytics dashboard for Herdr (`Ctrl+Shift+U` or Command Palette → **Usage Radar — Spend & Tokens**). Scans your local **Claude Code**, **Codex**, **Pi**, and **Gemini CLI** session transcripts to track Today / 5h Window / 7-Day / 30-Day spend, 5-hour burn rate, cache-hit ratio, 7-day trend bars, top Models / Projects / Providers, and a configurable **Daily Budget Guard** (plus a compact status-bar pill mode).

- **Recipe & Docs:** [`usage-radar/RECIPE.md`](usage-radar/RECIPE.md)
- **Shortcut:** [`usage-radar/keys.json`](usage-radar/keys.json) (`Ctrl+Shift+U`)
- **Mod source:** [`usage-radar/mods/usage-radar/`](usage-radar/mods/usage-radar/)

```sh
# Install Usage Radar standalone into Herdr
cp -R usage-radar/mods/usage-radar ~/.config/herdr-app/mods/usage-radar
herdr-app check ~/.config/herdr-app/mods/usage-radar
```

---

### 4. Agent Tuner — [`agent-tuner/`](agent-tuner/)

![Agent Tuner](agent-tuner/preview.png)

A live model, effort/thinking, and preset switcher for Herdr (`Ctrl+Shift+M` or Command Palette → **Agent Tuner — Model & Effort**). Auto-detects the focused agent provider (**Claude Code**, **Codex**, **Antigravity**, **Pi**, **Gemini CLI**, **OpenCode**) and dispatches 1-click **Fast / Balanced / Deep / Max** presets, model switches, effort steps, `/compact`, and mode cycles to either the focused agent or every agent of that provider in the active Space (plus OpenDeck trigger commands and a compact status-bar pill).

- **Recipe & Docs:** [`agent-tuner/RECIPE.md`](agent-tuner/RECIPE.md)
- **Shortcut:** [`agent-tuner/keys.json`](agent-tuner/keys.json) (`Ctrl+Shift+M`)
- **Mod source:** [`agent-tuner/mods/agent-tuner/`](agent-tuner/mods/agent-tuner/)

```sh
# Install Agent Tuner standalone into Herdr
cp -R agent-tuner/mods/agent-tuner ~/.config/herdr-app/mods/agent-tuner
herdr-app check ~/.config/herdr-app/mods/agent-tuner
```

---

## Project Structure

```text
herdr-common/
├── bomb-run/                       # Standalone Herdr Gallery mod package
│   ├── RECIPE.md                   # Gallery card & installation spec
│   ├── AGENT.md                    # Layout skin override reference
│   ├── preview.png                 # 1040×640 pixel-art poster
│   ├── keys.json                   # Optional Ctrl+Shift+G binding
│   └── mods/bomb-run/              # Runtime mod (JS, sprites, art)
│
├── doom-scroll/                    # Standalone Herdr Gallery mod package
│   ├── RECIPE.md                   # Gallery card & installation spec
│   ├── preview.png                 # 1040×640 preview poster
│   ├── keys.json                   # Optional Ctrl+Shift+D binding
│   └── mods/doom-scroll/           # Runtime mod (JS, SVG icons, Swift helper)
│
├── usage-radar/                    # Standalone Herdr Gallery mod package
│   ├── RECIPE.md                   # Gallery card & installation spec
│   ├── preview.png                 # 1040×640 spend & token dashboard poster
│   ├── keys.json                   # Optional Ctrl+Shift+U binding
│   └── mods/usage-radar/           # Runtime mod (JS, local session scanner.py)
│
├── agent-tuner/                    # Standalone Herdr Gallery mod package
│   ├── RECIPE.md                   # Gallery card & installation spec
│   ├── preview.png                 # 1040×640 model & effort switcher poster
│   ├── keys.json                   # Optional Ctrl+Shift+M binding
│   └── mods/agent-tuner/           # Runtime mod (JS, multi-provider tuner)
│
├── src/                            # Shared theme-pack engine & sync compiler
│   ├── sync.mjs                    # Generates mods, layout JSON, and install.sh
│   ├── schema.mjs                  # Pack config normalizer & validator
│   └── mods/                       # Shared engines (agents, alerts, arena, status, systems, tabs)
│
├── bin/
│   └── herdr-pack.mjs              # CLI for syncing, checking, testing, and validating packs
│
├── tools/
│   ├── build-bomb-run-art.py       # Deterministic Bomb Run sprites, art & preview builder
│   ├── build-doom-scroll-preview.py# Deterministic Doom Scroll preview poster builder
│   ├── build-usage-radar-preview.py# Deterministic Usage Radar preview poster builder
│   └── build-agent-tuner-preview.py# Deterministic Agent Tuner preview poster builder
│
└── test/                           # Unit & pack regression test suites
```

---

## Shared Pack Engine & Sync CLI

Herdr runs every mod inside its own directory sandbox, and each theme repository stays directly installable via `./install.sh` with zero external runtime dependencies.

`herdr-common` keeps **100% of the shared logic in one place**:

- Standalone **`bomb-run/mods/bomb-run/`** and **`doom-scroll/mods/doom-scroll/`** (single source of truth, synced verbatim into every theme pack)
- All 6 shared theme mod engines (`agents`, `alerts`, `arena`, `status`, `systems`, `tabs`) — where `<prefix>-tabs` wires **Files**, **Changes**, **Bomb Run**, and **Doom Scroll** in the top bar and registers the pack's Bomb Run skin override
- `layouts/<layout>.json` layout template and POSIX-safe `install.sh` installer template
- Comprehensive regression test suite covering standalone mods, skin overrides, themes, contrast, sprites, arena, mini-battles, arcade mechanics, notifications, docs, installer, and sync drift

Each theme repository only defines its own `pack.config.mjs`, `themes/*.json`, `backgrounds/**`, custom sprites/art, `tools/build-*.py`, and theme documentation.

### Commands

```sh
# Run herdr-common + standalone Bomb Run & Doom Scroll tests
npm test

# Rebuild Bomb Run art + both preview.png posters
npm run build:art

# Sync a single theme pack from herdr-common + its pack.config.mjs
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
