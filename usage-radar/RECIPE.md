# Usage Radar

A standalone Herdr companion mod (`Ctrl+Shift+U` or Command Palette → **Usage Radar — Spend & Tokens**) that scans your local AI agent CLI session logs (**Claude Code**, **Codex**, **Pi**, and **Gemini CLI**) with zero API keys to display live estimated spend, token volume, 5-hour burn rate, 7-day trends, model/project/provider breakdowns, and a daily Budget Guard.

## What you see

- **Floating window (`520×660`, `kind: "window"`, `keep: true`):**
  - **Header:** Live session & turn counts, active working agent ratio, `Refresh` button, and close (`✕`) control.
  - **Period Switcher:** Instant toggle across **Today**, **5h Window**, **7 Days**, and **30 Days**.
  - **KPI Strip:** Estimated spend (USD), total tokens (`In` / `Out`), and active **5h Burn Rate (`$/h`)** with cache-hit percentage.
  - **Daily Budget Guard:** Visual progress bar against your configurable daily USD limit (`$5` / `$10` / `$20` / `$50` / `$100`) with optional notification + sound alert.
  - **7-Day Spend Trend:** Interactive bar chart highlighting today and showing daily spend tooltips.
  - **Breakdown Panel:** Top **Models**, **Projects** (extracted from session `cwd`), and **Providers**, alongside cache-read and thinking token totals.
- **Compact status-bar pill (`props: { compact: true }`):** Renders a `22 px` live spend pill (`$4.20 · 1.4M`) with a budget-colored indicator dot; click to open the full dashboard.

## How it behaves

- **Local-only scanning:** Runs a fast zero-dependency Python 3 scanner (`scanner.py`) over local transcripts modified in the last 30 days (`~/.claude/projects/**/*.jsonl`, `~/.codex/sessions/**/*.jsonl`, `~/.pi/agent/sessions/**/*.jsonl`, `~/.gemini/tmp/**/chats/*.json`).
- **Turn deduplication:** Deduplicates streaming assistant chunks by `requestId` / `message.id` so token counts and USD estimates are never double-counted.
- **Auto-refresh:** Refreshes every 30 seconds while open and exposes `usage-radar.refresh` and `usage-radar.cycle-period` commands for keyboard shortcuts and OpenDeck actions.

## Built from

- **Mod directory:** `usage-radar/mods/usage-radar/`
  - `mod.json` — Floating window (`520×660`, `keep: true`) and 3 Command Palette commands.
  - `scanner.py` — Zero-dependency Python 3 JSONL/JSON transcript scanner and USD pricing aggregator.
  - `config.js` — Period definitions, budget presets, preference normalizer, and currency/token formatters.
  - `state.js` — Pure budget state, cache-hit ratio, and 7-day chart normalization helpers.
  - `ui.js` — Full dashboard view and compact status-bar pill view.
  - `main.js` — `UsageRadar` GPUI `View` controller (`checking()`-safe).
  - `icon.svg` — 24×24 tintable chart icon.
- **Optional keybinding (`usage-radar/keys.json`):** binds `ctrl-shift-u` to `mod.open:usage-radar`.
- **Host APIs:** `agents`, `appHome`, `checking`, `closeOverlay`, `exec` (`python3 scanner.py`), `home`, `nextCommand`, `notify`, `openOverlay`, `playSound`, `props`, `theme`.

## Watch out

- **Check safety:** `checking()` skips timers, `exec`, notifications, and `localStorage` so `herdr-app check` runs cleanly.
- **Subscription plans:** Displayed USD values are API-equivalent cost estimates derived from token counts and model pricing tables (useful even on flat-rate Pro/Max plans to compare model efficiency and 5-hour burn pace).

## Done when

1. `node --test test/usage-radar.test.mjs` passes with zero failures.
2. `herdr-app check usage-radar/mods/usage-radar` prints `check passed`.
3. Opening **Usage Radar** displays your real local token & spend breakdown.
