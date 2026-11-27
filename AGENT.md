# Overriding Bomb Run from Any Herdr Layout (`AGENT.md`)

This guide explains how an AI agent or layout author can customize **Bomb Run** (`mods/bomb-run`) for any Herdr layout—swapping anything from a single bomb sprite up to a complete themed game (like Avengers Bomb Run, Star Wars Bomb Run, or Hogwarts Spell Run)—without forking or duplicating the game engine.

## How overrides work

`mods/bomb-run` ships with complete default pixel art (`mods/bomb-run/sprites/` and `mods/bomb-run/art/`) and a default 8-character cast (`sapper`, `bot`, `spark`, `ember`, `frost`, `volt`, `shade`, `titan`).

At render time, Bomb Run deep-merges override layers on top of `DEFAULT_CONFIG` in **ascending priority** (later layers win):

| Priority | Source | Best for | Requires JS? |
| --- | --- | --- | --- |
| 1 (lowest) | `DEFAULT_CONFIG` (`mods/bomb-run/config.js`) | Built-in standalone defaults | No |
| 2 | `~/.config/herdr-app/mods/bomb-run/override.json` | Global personal reskin across all layouts | No |
| 3 | `~/.config/herdr-app/mods/bomb-run/overrides/<layout>.json` | Drop-in skin for a specific layout name | No |
| 4 | `shared("bomb-run.override")` | Runtime override from another mod (all layouts) | Yes |
| 5 | `shared("bomb-run.overrides")[layoutName]` | **Recommended for theme packs:** styles Bomb Run automatically from both a docked panel AND Command Palette / `Ctrl+Shift+G` while that layout is active | Yes (one call in `init`) |
| 6 (highest) | `props.override` (inline object or relative `.json` path) | Direct per-block override inside `layouts/<name>.json` | No |

All asset paths are resolved relative to `~/.config/herdr-app` (Herdr's app home), just like Herdr's `image("mods/...")` API.

---

## Method 1: Zero-JS Override via `layouts/<name>.json` (`props.override`)

If you only edit a layout JSON file and have no custom JS mods, embed `bomb-run` in a layout block and pass `props.override` either **inline** or as a **JSON file path**:

### Option 1A — Inline partial override (e.g. swap only bomb & crate sprites)

```json
{
  "id": "bomb-run",
  "title": "Bomb Run",
  "type": "block",
  "content": {
    "mod": "bomb-run",
    "props": {
      "panel": "panel",
      "stack": "panel-body",
      "child": "bomb-run",
      "override": {
        "art": {
          "files": {
            "bomb-0.svg": "mods/my-theme/art/custom-bomb-0.svg",
            "bomb-1.svg": "mods/my-theme/art/custom-bomb-1.svg",
            "bomb-2.svg": "mods/my-theme/art/custom-bomb-2.svg",
            "crate-0.svg": "mods/my-theme/art/custom-crate-0.svg"
          }
        }
      }
    }
  }
}
```

### Option 1B — External JSON manifest file

Keep `layouts/<name>.json` small by pointing `override` to a JSON file inside your mod folder:

```json
{
  "id": "bomb-run",
  "title": "My Arcade",
  "type": "block",
  "content": {
    "mod": "bomb-run",
    "props": {
      "panel": "panel",
      "stack": "panel-body",
      "child": "bomb-run",
      "override": "mods/my-layout-tabs/bomb-run-override.json"
    }
  }
}
```

---

## Method 2: Layout-Scoped Shared State (Recommended for Theme Packs)

When a user opens Bomb Run from the **Command Palette** (`mod.open { name: "bomb-run" }`) or presses **`Ctrl+Shift+G`**, Herdr opens `bomb-run` as a dialog overlay without your layout block's `props`.

To ensure your layout's skin applies **everywhere** (docked side panel, expanded dialog, Command Palette, and keyboard shortcut) while automatically reverting to default Bomb Run when the user switches back to `main`, register your override in `shared("bomb-run.overrides")` inside any mounted mod of your layout (for example, your `tabs` or `agents` mod):

```js
import { checking, shared, setShared } from "herdr";
import { BOMB_RUN_OVERRIDE } from "./bomb-run-override.js";

function registerBombRunOverride(layoutName) {
  if (checking()) return;
  const current = shared("bomb-run.overrides");
  const map = current && typeof current === "object" && !Array.isArray(current) ? current : {};
  setShared("bomb-run.overrides", { ...map, [layoutName]: BOMB_RUN_OVERRIDE });
}
```

Call `registerBombRunOverride("my-layout")` inside your mod's `init()`. Always spread `...map` so multiple installed layouts coexist peacefully in the same Herdr home!

> **Tip:** Combining Method 2 (`shared("bomb-run.overrides")[layoutName]`) with Method 1B (`props.override: "mods/<mod>/bomb-run-override.json"`) guarantees instant frame-0 rendering inside the layout AND standalone portability if a user copies the panel block alone.

---

## Method 3: Drop-In File Override (No Layout or Mod Edits)

Drop a JSON file directly into the Herdr app home without touching any layout JSON or mod JS:

- **For one layout only:** `~/.config/herdr-app/mods/bomb-run/overrides/<layout-name>.json`
- **For all layouts globally:** `~/.config/herdr-app/mods/bomb-run/override.json`

Bomb Run reads these files automatically on startup (skipping them during `herdr-app check`).

---

## Complete Override Schema Reference

Every field is **optional**. Omit anything you want to inherit from Bomb Run's defaults.

```jsonc
{
  // Optional skin identifier (triggers clean reset when switching skins)
  "id": "my-theme-arcade",

  // Optional DOM id prefix for UI nodes (default: "bomb-run")
  "domPrefix": "bomb-run",

  // Display title used in warnings/logging
  "title": "My Arcade",

  // Directory for board/prop/bomb/blast/buff/lettering SVGs
  // Default: "mods/bomb-run/art"
  "artDir": "mods/my-theme/arcade",

  // Optional separate directory for walking atlases (<hero>-<facing>.svg)
  // Defaults to "<artDir>/actors" when omitted or null
  "actorsDir": "mods/my-theme/actors",

  // Directory for 32x32 portrait SVGs (<hero>.svg) shown in Pilot strip & Options
  // Default: "mods/bomb-run/sprites"
  "spriteDir": "mods/my-theme/sprites",

  // Shared state key mapping agent.address -> heroId (e.g. from your agents mod)
  // Default: "bomb-run.cast"
  "castKey": "my-theme-agents.cast",

  // Optional shared state key mapping active space.id -> locationId (for toolbar tooltip)
  // Default: null
  "locationsSharedKey": "my-theme.locations",
  "locationNames": { "bridge": "Command Bridge" },
  "defaultLocationName": "Arcade Sector",

  // localStorage key for per-agent { xp, level } saves
  // Default: "bomb-run-progress"
  "progressKey": "my-theme-progress",

  // Cast configuration (override together when replacing characters)
  "defaultHero": "knight",
  "repeatable": "goblin",
  "replaceHeroNames": true, // auto-enabled when spriteDir/actorsDir/hostiles is set
  "heroNames": {
    "knight": "Sir Byte",
    "goblin": "Goblin",
    "mage": "Arcane Mage"
  },
  "hostiles": ["goblin", "mage", "knight"],

  // 5 XP rank tiers
  "ranks": [
    { "xp": 0, "title": "Novice" },
    { "xp": 200, "title": "Scout" },
    { "xp": 600, "title": "Veteran" },
    { "xp": 1200, "title": "Captain" },
    { "xp": 2200, "title": "Legend" }
  ],

  // Upgrade names/colors/hints (keys: range, nova, echo, rack, line, speed)
  "buffs": {
    "range": { "name": "Blast extender", "short": "Range", "level": 2, "xp": 200, "color": "#f2bd66", "hint": "..." }
  },

  // Deck list (each layout MUST be 11 strings of length 13 with outer "#" border)
  "decks": [
    {
      "id": "dungeon",
      "name": "Stone Crypt",
      "accent": "#8fd4a8",
      "floor": "#1a2024",
      "wall": "#3d464d",
      "prop": "pillar",
      "hint": "Stone pillars block blasts.",
      "layout": [
        "#############",
        "#...........#",
        "#.#.#.#.#.#.#",
        "#...........#",
        "#.#.#.#.#.#.#",
        "#...........#",
        "#.#.#.#.#.#.#",
        "#...........#",
        "#.#.#.#.#.#.#",
        "#...........#",
        "#############"
      ]
    }
  ],

  // Art filenames, palette, and surgical per-file overrides
  "art": {
    "crate": "crate-0.svg",
    "bombPrefix": "bomb",
    "artWidths": { "title": 33, "victory": 46, "defeat": 43, "paused": 40 },
    "palette": {
      "ink": "#09131f",
      "text": "#d8dfce",
      "muted": "#92a7b3",
      "mint": "#91bdb4",
      "edge": "#415563",
      "cardBg": "#101e2bf5",
      "buttonBg": "#90b8ac",
      "buttonHover": "#b0d1bf",
      "buttonInk": "#0b1a24"
    },
    // Surgical per-file overrides (keep artDir as default and swap just a few files!)
    "files": {
      "bomb-0.svg": "mods/my-theme/my-bomb-0.svg",
      "blast-h-0.svg": "mods/my-theme/my-blast-h-0.svg"
    },
    // Surgical per-hero portrait overrides
    "portraits": {
      "sapper": "mods/my-theme/custom-hero.svg"
    },
    // Surgical per-hero per-facing walking atlas overrides
    "actors": {
      "sapper": {
        "down": "mods/my-theme/actors/custom-hero-down.svg",
        "up": "mods/my-theme/actors/custom-hero-up.svg",
        "left": "mods/my-theme/actors/custom-hero-left.svg",
        "right": "mods/my-theme/actors/custom-hero-right.svg"
      }
    }
  },

  // UI labels (override any subset)
  "labels": {
    "unit": "Deck",
    "unitShort": "D",
    "payloadNoun": "payload",
    "payloadUpgradeMsg": "Bomb strength upgraded",
    "payloadNames": { "standard": "Standard", "nova": "Nova", "echo": "Echo" },
    "readyLine": "Clear the deck. Stay clear of the blast.",
    "readyButton": "Start run",
    "wonButton": "Next deck",
    "lostContact": "Intercepted · XP saved",
    "lostBlast": "Caught in the blast · XP saved",
    "lostButton": "Retry deck",
    "pausedLine": "Your run is paused and safe.",
    "pausedButton": "Resume run",
    "echoTooltip": "Second explosion incoming — clear this lane",
    "echoBanner": "Echo blast incoming — stay clear",
    "boardAriaPrefix": "Pixel-art arcade deck",
    "panelAria": "Bomb Run — pixel-art arcade game",
    "optionsTitle": "Mission options",
    "optionsButtonTip": "Mission options & upgrades",
    "practiceRole": "Training pilot",
    "linkedHint": "When linked, idle agents freeze the run — including every fuse.",
    "loadoutHeader": "LOADOUT",
    "bombPlural": "bombs",
    "restartLabel": "Restart this deck",
    "restartTip": "Restart deck — keep XP and unlocks [R]",
    "keysHint": "WASD / arrows · Space bomb · Q line · E payload",
    "scoreLabel": "Score",
    "hostilesLabel": "Hostiles",
    "bombCapAria": "Bombs",
    "prevPilotTip": "Previous pilot — load their progress",
    "nextPilotTip": "Next pilot — load their progress",
    "railHint": "WASD move · Space bomb",
    "payloadTipPrefix": "Payload",
    "lineTip": "Plant facing line [Q]",
    "dropLabel": "Bomb",
    "dropTip": "Place a bomb [Space]"
  }
}
```

---

## Sprite & Asset Specification

When authoring custom SVGs for an override, match these exact dimensions so Bomb Run scales cleanly across all Herdr zoom factors:

| Asset | Default filename(s) | ViewBox / Size | Notes |
| --- | --- | --- | --- |
| Character portraits | `<spriteDir>/<hero>.svg` | `0 0 32 32` | Transparent background, `shape-rendering="crispEdges"`. Shown in Pilot strip (24×24) & Options (28×28). |
| Walking atlases | `<actorsDir>/<hero>-{down,up,left,right}.svg` | `0 0 96 32` | 3 horizontal 32×32 frames: `0..31` idle, `32..63` left stride, `64..95` right stride. |
| Deck backgrounds | `<artDir>/deck-<deck.id>.svg` | `0 0 208 224` | 13×14 tiles at 16 px/tile: rows 0–1 (32 px) skyline/header, rows 2–12 (176 px) 13×11 board, row 13 (16 px) footer hatch. |
| Solid deck props | `<artDir>/<deck.prop>.svg` | `0 0 16 16` | Drawn on every interior `#` cell. |
| Destructible crate | `<artDir>/<art.crate>` (`crate-0.svg`) | `0 0 16 18` | Slightly taller than a tile; bottom-aligned for 2.5D depth. |
| Bombs (3 fuse frames) | `<artDir>/<art.bombPrefix>-{0,1,2}.svg` | `0 0 16 16` | `0` idle/paused, `0↔1` slow fuse, `1↔2` fast fuse (< 600 ms). |
| Plasma blasts | `<artDir>/blast-{h,v}-{0,1,2}.svg` | `0 0 16 16` | 3 horizontal frames + 3 vertical frames; center tiles draw both. |
| Buff icons | `<artDir>/buff-{range,nova,echo,rack,line,speed}.svg` | `0 0 16 16` | Shown in Pilot strip (12×12) & Options drawer (14×14). |
| Ground shadow | `<artDir>/shadow.svg` | `0 0 16 16` | Drawn beneath every actor independently of gait frame. |
| Echo beacon | `<artDir>/echo-beacon.svg` | `0 0 16 16` | Pulses on tiles awaiting a second Echo detonation. |
| Bitmap lettering | `<artDir>/{title,victory,defeat,paused}.svg` | `<w> × 5` | Set `art.artWidths.<name>` to the SVG's natural width (`<w>`). |

> **Tip for agents generating character sprites:** Only use `<rect>` pixel geometry with `shape-rendering="crispEdges"` — avoid `<text>`, `<image>`, `<script>`, `<filter>`, or external fonts so SVGs render identically on macOS, Linux, and Windows.

---

## Common Override Recipes

### 1. Swap ONLY the characters (keep all default decks, bombs & blasts)

```json
{
  "spriteDir": "mods/my-layout-agents/sprites",
  "actorsDir": "mods/my-layout-agents/actors",
  "castKey": "my-layout-agents.cast",
  "defaultHero": "alice",
  "repeatable": "drone",
  "heroNames": {
    "alice": "Alice",
    "bob": "Bob",
    "drone": "Security Drone"
  },
  "hostiles": ["drone", "bob", "alice"]
}
```

### 2. Swap ONLY bombs and blasts (keep default cast & decks)

```json
{
  "art": {
    "files": {
      "bomb-0.svg": "mods/my-skin/art/potion-0.svg",
      "bomb-1.svg": "mods/my-skin/art/potion-1.svg",
      "bomb-2.svg": "mods/my-skin/art/potion-2.svg",
      "blast-h-0.svg": "mods/my-skin/art/spark-h-0.svg",
      "blast-h-1.svg": "mods/my-skin/art/spark-h-1.svg",
      "blast-h-2.svg": "mods/my-skin/art/spark-h-2.svg",
      "blast-v-0.svg": "mods/my-skin/art/spark-v-0.svg",
      "blast-v-1.svg": "mods/my-skin/art/spark-v-1.svg",
      "blast-v-2.svg": "mods/my-skin/art/spark-v-2.svg"
    }
  }
}
```

### 3. Dock Bomb Run into a custom layout's side panel

In `layouts/<your-layout>.json`, add `bomb-run` inside your right-hand `panel-body` stack:

```json
{
  "id": "bomb-run",
  "title": "Bomb Run",
  "type": "block",
  "content": {
    "mod": "bomb-run",
    "props": {
      "panel": "panel",
      "stack": "panel-body",
      "child": "bomb-run",
      "override": "mods/my-tabs/bomb-run-override.json"
    }
  }
}
```

And in your tab-bar mod, reference `mods/bomb-run/icon.svg` (or your own icon) and call:

```js
run("layout.select", { stack: "panel-body", child: "bomb-run" });
run("layout.show", { id: "panel" });
```

---

## Verification Checklist for Agents

Before finishing any Bomb Run override:

1. Run `herdr-app check ~/.config/herdr-app/mods/bomb-run` (and any custom mods in your layout).
2. Confirm every referenced asset path exists relative to `~/.config/herdr-app`:
   - Every hero in `hostiles` and `defaultHero` has a portrait at `<spriteDir>/<hero>.svg` (or `art.portraits.<hero>`) and 4 walking atlases (`down`, `up`, `left`, `right`).
   - Every deck has a valid 11×13 `layout` with solid outer `#` borders, open `(1,1)` spawn, no sealed pockets, a `deck-<id>.svg`, and a `<prop>.svg`.
3. Open Bomb Run both from your layout's panel (if docked) and via `herdr-app do mod.open --name bomb-run`, then switch to Herdr's `main` layout and verify the default standalone sprites still appear cleanly.
