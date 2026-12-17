# Agent Tuner

A standalone Herdr companion mod (`Ctrl+Shift+M` or Command Palette → **Agent Tuner — Model & Effort**) that auto-detects the active coding agent provider (**Claude Code**, **Codex**, **Antigravity**, **Pi**, **Gemini CLI**, **OpenCode**) and lets you switch **Model**, **Effort / Thinking**, **1-Click Presets**, and **Session Controls** (`/compact`, permission mode cycle, `/cost`, `/context`) in one tap — for either the focused agent or every agent of that provider in the active Space.

## What you see

- **Floating window (`470×580`, `kind: "window"`, `keep: true`):**
  - **Header:** Active Space, detected provider & live model readout, **Scope toggle** (`Focused (1)` vs `Space (N)`), and close (`✕`) button.
  - **Provider Tabs:** Auto-highlighted provider (`CLAUDE •`, `CODEX`, `AGY`, `PI`, `GEMINI`, `OPENCODE`) with manual override support.
  - **1-Click Presets:** Fast, Balanced, Deep, and Max combos dispatching model + effort together.
  - **Model & Effort Grids:** One-tap model selection (`Opus`, `Sonnet`, `Haiku`, `GPT-5.4`, `o3`, `2.5 Pro`, etc.) and thinking/effort selector (`Low`, `Medium`, `High`, `Max`).
  - **Session Controls:** Provider-aware quick controls (`Cycle Mode` / `Shift+Tab`, `/compact`, `/cost`, `/context`, `/diff`, `/stats`).
- **Compact status-bar pill (`props: { compact: true }`):** Renders a `22 px` live badge (`Opus 4.6 · high`) showing your focused agent's model & effort; click to open the full tuner.

## How it behaves

- **Native terminal dispatch:** Uses Herdr's `hc(["send", address, command])` for slash commands (`/model ...`, `/effort ...`, `/compact`) and `run("terminal.send_key", ...)` for key chords (`shift-tab`, `ctrl-p`, `tab`).
- **Live detection:** Periodically inspects the focused agent screen via `hc(["read", address])` to highlight the active model & effort level.
- **Command Palette & OpenDeck ready:** Exposes `agent-tuner.preset-fast`, `agent-tuner.preset-balanced`, `agent-tuner.preset-deep`, `agent-tuner.effort-up`, `agent-tuner.effort-down`, `agent-tuner.compact`, and `agent-tuner.cycle-mode` via `nextCommand()` so keyboard shortcuts and OpenDeck buttons/dials can trigger presets directly.

## Built from

- **Mod directory:** `agent-tuner/mods/agent-tuner/`
  - `mod.json` — Floating window (`470×580`, `keep: true`) and 8 Command Palette commands.
  - `providers.js` — Provider profiles, canonical detection, live screen parser, and effort stepping.
  - `dispatch.js` — Focused vs Space-wide target resolver and `hc send` / `terminal.send_key` dispatcher.
  - `ui.js` — Full tuner window and compact status-bar pill view.
  - `main.js` — `AgentTuner` GPUI `View` controller (`checking()`-safe).
  - `icon.svg` — 24×24 tintable sliders icon.
- **Optional keybinding (`agent-tuner/keys.json`):** binds `ctrl-shift-m` to `mod.open:agent-tuner`.
- **Host APIs:** `agents`, `checking`, `closeOverlay`, `focused`, `hc`, `nextCommand`, `openOverlay`, `props`, `run`, `theme`.

## Watch out

- **Check safety:** `checking()` skips timers, `hc`, and `localStorage` so `herdr-app check` passes cleanly.
- **Idle prompt timing:** Slash commands are sent straight into the target terminal via `hc send`; best used while the agent is waiting for input (or paused).

## Done when

1. `node --test test/agent-tuner.test.mjs` passes with zero failures.
2. `herdr-app check agent-tuner/mods/agent-tuner` prints `check passed`.
3. Opening **Agent Tuner** detects your focused agent and applies model/effort changes on tap.
