# Bomb Run

A standalone Bomberman-style pixel-art arcade mini-game for Herdr that runs inside a dialog overlay (`Ctrl+Shift+G` or Command Palette → **Bomb Run**) or docks into any layout's side panel. It ships with its own original 8-character pixel-art cast, eight distinct arcade decks, sizzling bombs, plasma blasts, per-agent XP and rank progression, an optional **Thinking only** mode that only lets you play while your selected AI agent is actively working, and a full override system so any Herdr layout can reskin its sprites, characters, decks, palette, or labels without duplicating the engine.

![Bomb Run](preview.png)

## What you see

Bomb Run wraps a crisp pixel-art arena inside compact Herdr-themed chrome (`surface`, `foreground`, `muted`, `dim`, `border`, `raised`, `selected`, `accent`, `popover`). The preview above is a pixel-art poster built directly from the mod's own sprites, bomb, blast, crate, echo beacon, and upgrade artwork.

- **Top toolbar — 36 px high (`px: 8`, `gap: 5`).** Left to right: a 22×22 px `raised` badge showing the two-digit deck number (`01`, `02`, ...) in `JetBrains Mono` (`accent`), the truncated deck name (`11 px`, medium, with a tooltip showing `deck · location` and tactical hint), then 24×24 px pixel-icon tool buttons: **Pause / Resume**, **Thinking only** link toggle (`selected` background and `accent` icon when active), **Mission options** sliders button, **Expand** (hidden when already in a dialog overlay), and **Close** (`×`).
- **Centered game frame — `13 × tileSize` px wide.** Automatically scales `tileSize` to even pixel increments between `12` and `40` px based on viewport dimensions divided by `settings().zoom`. Keeps three attached rows together so nothing drifts apart:
  1. **Inline HUD — 26 px high.** Displays `Score` (4-digit zero-padded `JetBrains Mono`), `Hostiles` (`remaining/total`), and elapsed run timer (`MM:SS`).
  2. **Pixel-art deck canvas — `13 × tileSize` wide by `14 × tileSize` tall.** Uses `ink` (`#09131f`) backdrop behind a 208×224 px `crispEdges` deck SVG (30 px forward viewports/skyline + 11×13 tile interior + 16 px service hatch). Solid zone props occupy `16×16` tiles; destructible crates occupy `16×18` tiles anchored to the tile bottom. Active bombs pulse across 3 frames and grow slightly with blast range; blasts draw horizontal and/or vertical 3-frame plasma strips (with a `#f4984633` wash on wide Nova tiles). Actors render at `1.2×` tile size with a grounded shadow and 3-frame (`96×32`) directional walking atlases sorted by Y coordinate; the player has a 4×2 px `mint` (`#91bdb4`) overhead pip. Low-positioned state cards (`#101e2bf5`, 1 px `#415563` border, max 260 px wide) show bitmap lettering (`title`, `victory`, `defeat`, `paused`), one-line status, and a `#90b8ac` action button (`↵`) without obscuring the center of the board.
  3. **Pilot strip — 40 px high.** Shows the selected hero's 24×24 px portrait, hero name, rank title + XP (`Cadet · 0 / 200`), a 5 px live status dot (`working`, `blocked`, `done`, `dim`, or `accent`), range badge + number, bomb icon + `available/capacity`, optional `‹`/`›` agent switcher buttons when multiple agents exist, and a 2 px bottom XP progress bar.
- **Optional on-screen D-pad — 28 px high.** Hidden by default; toggled from Mission options (`←`, `↑`, `↓`, `→`).
- **Control rail — 30 px high (`px: 10`).** Compact key hint on the left (`WASD move · Space bomb`) plus action buttons on the right: `E` payload selector (once Nova or Echo is unlocked), `Q` line launcher (once Line is unlocked), and the highlighted **Bomb** drop button.
- **Mission options drawer — absolute popover (`right: 8`, `top: 36`, 240–310 px wide, scrollable).** Displays pilot portrait/status, **Thinking only** switch, current loadout summary, all 6 upgrade milestones with 14×14 px icons and unlock status, **On-screen controls** switch, **Restart this deck**, and keyboard reference.

## How it behaves

- **Controls & focus.** Click anywhere or press `Enter` / **Start run** to begin and focus the view. Hold `WASD` or arrow keys to move tile-by-tile (`160 ms/tile`, or `120 ms/tile` with Sprint boots); GPUI interpolates `left`/`top` smoothly while discrete collision and ticks advance every `40 ms`. Press `Space` to plant a bomb, `Q` to plant a facing line of bombs (up to remaining capacity), `E` to cycle payloads (`Standard`, `Nova`, `Echo`), `P` to pause/resume, `R` to restart the current deck (keeping XP and unlocks), and `Escape` to close Mission options first, pause an active run second, or close/hide the overlay/panel when stopped.
- **Auto-pause.** Runs never start automatically and never steal focus on mount. While playing, if focus leaves the mod, the Herdr window is hidden (`window()?.visible === false`), or a docked side panel switches to another stack child / hides, the run pauses immediately and clears held movement keys.
- **Thinking only mode.** Toggled from the toolbar link icon or Mission options and persisted in `localStorage` under `thinking-only` (defaults to `false`). When enabled, simulation ticks, bomb fuses, echo timers, and all movement/bomb inputs freeze whenever the selected agent's status is not `working` (`idle`, `done`, `blocked`, `error`, or disconnected):
  - **Working:** Green/accent indicator; play proceeds normally. If a run was frozen by non-working status and the agent returns to `working`, the run resumes seamlessly unless it was manually or focus-paused.
  - **Idle / Done / Blocked / Offline:** Amber `working` status dot on the pilot strip and a disabled `Waiting for agent` state card; fuses and enemies remain frozen without resetting the run.
- **Game mechanics & upgrades.** Bombs detonate after `1800 ms` (or immediately if hit by another flame, causing chain reactions) and leave flames for `700 ms`. Destroying crates awards `+10` score / `+5` XP; defeating enemies awards `+100` score / `+40` XP; clearing all enemies (after all bombs and echoes finish) wins the deck for `+250` score / `+75` XP. There is no dropped loot and no infinite stacking. All six upgrades require **both** deck level and XP:
  - **Blast extender (Range):** Deck 2 & 200 XP → range 3 (range 4 at Deck 5 / 1200 XP; max 5 at Deck 8 / 2200 XP).
  - **Extra magazine (Rack):** Deck 3 & 600 XP → 2 active bombs (max 3 at Deck 8 / 2200 XP).
  - **Line launcher (Line):** Deck 5 & 900 XP → `Q` plants a facing line of bombs.
  - **Nova payload (Nova):** Deck 6 & 1400 XP → optional 3-tile-wide blast lanes; mutually exclusive with Echo.
  - **Sprint boots (Speed):** Deck 7 & 1800 XP → single speed tier (`160 ms` → `120 ms` per tile).
  - **Echo charge (Echo):** Deck 8 & 2400 XP → optional second detonation `1000 ms` after the first, with pulsing `echo-beacon.svg` warning and banner; victory waits until the echo finishes; mutually exclusive with Nova.
- **Ranks & per-agent progress.** Five ranks (`Cadet` 0, `Scout` 200, `Veteran` 600, `Commander` 1200, `Legend` 2200 XP). Progress (`{ xp, level }`) is saved per agent address in `localStorage` under `bomb-run-progress` (or the active skin's `progressKey`) and merged safely across concurrent views without writing on idle ticks. Switching agents (`‹`/`›`) loads that agent's saved profile and character.
- **Cast & deck progression.** Default cast has 8 original pixel-art characters (`sapper`, `bot`, `spark`, `ember`, `frost`, `volt`, `shade`, `titan`). Named characters never repeat across player and enemies; only the repeatable unit (`bot` by default) may repeat. Eight unique 13×11 decks cycle cleanly on higher levels with increasing enemy counts (4 to 8), crate density, and patrol speed (`900 ms` down to `420 ms`).
- **Live layout overrides.** Bomb Run automatically merges overrides from (lowest to highest priority): `DEFAULT_CONFIG`, `mods/bomb-run/override.json`, `mods/bomb-run/overrides/<layout>.json`, `shared("bomb-run.override")`, `shared("bomb-run.overrides")?.[shared("layout")]`, and `props().override` (inline object or JSON path). Any layout can override single sprites, the character cast, all 8 decks, palette, buffs, ranks, and labels—see [AGENT.md](AGENT.md).

## Built from

- **Mod directory:** `mods/bomb-run/`
  - `mod.json` — `"place": "none"`, `"title": "Bomb Run"`, dialog overlay `720×700`, command palette entry `Bomb Run` → `mod.open { name: "bomb-run" }`.
  - `main.js` — `BombRun` `View` controller, keyboard/focus/timer loop, per-agent persistence, and runtime override loader.
  - `config.js` — `DEFAULT_CONFIG`, deep-merging `resolveConfig()`, and per-asset path resolvers (`resolveAsset`, `resolveActorAtlas`, `resolvePortrait`).
  - `decks.js` — `DEFAULT_DECKS` (8 13×11 zone layouts and props).
  - `game.js` — Pure simulation model (`newGame`, `nextLevel`, `movePlayer`, `placeBomb`, `placeLine`, `blastCells`, `powerFor`, `trainingFor`, `cyclePayload`, `tick`).
  - `scene.js` — Pixel-art board, props, bombs, blasts, directional walking atlases, notices, and low state cards.
  - `ui.js` — Toolbar, inline HUD, pilot strip, optional D-pad, control rail, and Mission options popover.
  - `icon.svg` — 24×24 tintable bomb glyph for layouts that add a tab-bar button.
  - `sprites/*.svg` — 8 default 32×32 `crispEdges` character portraits.
  - `art/**` — 8 deck SVGs (208×224), 8 solid props (16×16), 2 crates (16×18), 3 bomb phases (16×16), 6 blast frames (16×16), 6 buff icons (16×16), `shadow.svg`, `echo-beacon.svg`, 5 bitmap titles, and 32 walking atlases (`actors/<hero>-{down,up,left,right}.svg`, 96×32).
- **Optional keybinding snippet (`keys.json`):** Maps `ctrl-shift-g` in `global` to `mod.open:bomb-run`.
- **Host APIs used:** `agents`, `appHome`, `checking`, `closeOverlay`, `layout`, `openOverlay`, `props`, `readTextFile`, `run` (`layout.hide` only when docked), `settings`, `shared`, `spaces`, `theme`, `window`. No `exec`, no `hc`, no network calls, and never mutates real agents or terminals.
- **Art generator:** `tools/build-bomb-run-art.py` (Python 3 stdlib only) deterministically regenerates every default sprite, art SVG, and `preview.png`.

## Watch out

- `checking()` must guard `localStorage` reads/writes, `cx.timer.every`, and `readTextFile` calls so `herdr-app check mods/bomb-run` stays side-effect-free.
- `on_size_change` reports window pixels; always divide by `settings().zoom` before fitting tiles, and round `tileSize` down to even integers (`12..40`) so pixel art stays sharp.
- Nova blast calculation must evaluate against the intact board before clearing destructible tiles so a wide pulse cannot tunnel through a wall/crate destroyed earlier in the same detonation.
- Echo detonations must delay victory until `game.echoes.length === 0` and must never spawn recursive echoes.
- When docked in a layout's panel stack, pass `props: { panel: "panel", stack: "panel-body", child: "<id>" }` so focus/tab-switch auto-pause and the Close button (`layout.hide`) work. Do not add a `header` to `panel-body` or Bomb Run will get a duplicate tab strip.
- Override resolution rejects malformed deck grids (must be 11 rows × 13 columns) and strips prototype-pollution keys; missing optional JSON override files fail silently without logging errors.

## Done when

1. `herdr-app check mods/bomb-run` passes with zero errors.
2. Opening **Bomb Run** via Command Palette (`herdr-app do mod.open --name bomb-run`) or `Ctrl+Shift+G` on Herdr's default `main` layout renders the pixel-art deck, default Sapper/Patrol Bot cast, toolbar, inline HUD, and pilot strip cleanly at any zoom level (`0.8×`–`2×`).
3. Pressing `Enter` starts the run, holding `WASD`/arrows walks with 3-frame directional stride animation, `Space` plants bombs that destroy crates and enemies with chain reactions, `P` / `Escape` / focus loss auto-pause without advancing elapsed time, and `R` resets while retaining XP and unlocked decks.
4. Enabling **Thinking only** freezes all ticks, fuses, echoes, and inputs whenever the selected agent is not `working`, and resumes without resetting when the agent returns to `working`.
5. Supplying a partial or full override via `props.override`, `shared("bomb-run.overrides")[layout]`, or `mods/bomb-run/overrides/<layout>.json` swaps sprites, actors, decks, palette, and labels live while leaving other layouts on the default standalone artwork.
