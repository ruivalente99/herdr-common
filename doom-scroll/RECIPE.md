# Doom Scroll

An agent-gated vertical short-video companion mod for Herdr (**TikTok**, **Instagram Reels**, and **YouTube Shorts**) that runs inside a `420×740` dialog overlay (`Ctrl+Shift+D` or Command Palette → **Doom Scroll**) or docks in any layout's right-hand side panel beside **Files**, **Changes**, and **Bomb Run**. Content unlocks **strictly while an AI agent is actively working**, pauses and hides immediately the moment the agent finishes or asks for permission (`blocked`), and lets you jump straight back to that agent's terminal with one click or `Enter`.

![Doom Scroll](preview.png)

## What you see

Doom Scroll wraps a vertical short-video stage inside compact Herdr-themed chrome (`surface`, `chrome`, `foreground`, `muted`, `dim`, `border`, `raised`, `selected`, `accent`, `working`, `blocked`, `done`).

- **Top toolbar — 36 px high (`chrome` surface, 1 px `border` bottom divider).** Platform selector pills (`TikTok`, `Reels`, `Shorts`), a conditional `Sign in` button (automatically hidden per platform once an active session cookie is detected, and hidden below `330 px` width), plus crisp 14×14 tintable vector SVG buttons (`mods/doom-scroll/icons/*.svg`): **Mute / Unmute**, **Reload**, **Settings**, and **Close**.
- **Main stage (`flex_1`, full width, scrollable when short).** Swaps cleanly between four in-flow views without ever overlapping the toolbar or bottom strip:
  1. **Lock Screen (when locked):** shows the active platform icon and status pill (`LOCKED`, `DONE`, `BLOCKED`, `QUOTA`, `OFFLINE`, or `PAUSED`), actionable agent cards with status dot, real agent program icon (`agent.program.icon`), and `Focus ↵`, three daily stat cells (`Today`, `Saves`, `Skips`), and conditional `Sign in` / `Import cookies` buttons when not yet signed in.
  2. **Sign-In view (while `loginMode` is active):** shows an accent-bordered card explaining the connected `520×740` floating sign-in window with a `Done signing in` button.
  3. **Live player stage (when unlocked):** on macOS, docks a borderless, shadow-free native `WKWebView` window (`dockedWindow`, `.normal` level ordered right above Herdr's `CGWindow` so Spotlight/Raycast/notifications stay on top, with automatic `0.92×` page zoom for narrow panels and smooth 30 ms window-move tracking); in External Browser mode or on Linux/Windows, shows an `Open <Platform> ↗` launch card.
  4. **Settings view (`⚙`):** responsive scrollable settings inside the stage for **Unlock rule** (`Any working agent`, `Active space agent`, `Selected agent only`), **Behavior & Display** (`Lock on blocked agent`, `Auto-advance clips`, `Floating phone window`, `External browser mode`, `Daily time limit`: `Off`/`15m`/`30m`/`60m`), **Account & Session** (live per-platform `Signed in` badge, `Sign in` / `Switch account`, `Import cookies`), and **Session & Player** (`Restart player`, `Sign out`, `Reset stats`, and keyboard reference).
- **Bottom live agent strip — 38 px high.** Features a 2 px top status bar (pulsing `working` while live, `blocked` when blocked or daily quota is reached), live status dot + real agent program icon, active agent summary, `LIVE · MM:SS` timer, playback speed pill (`1×`/`1.25×`/`1.5×`/`2×`), Back (`‹`), Open Current Clip (`↗`), optional `‹`/`›` agent switcher in `selected` scope, and `↑`/`↓` clip skip buttons.

## How it behaves

- **Strict agent gating & daily quota.** `evaluateGate()` unlocks only when the watched scope (`any`, `space`, or `selected`) has at least one `working` agent, no `blocked` interrupt overrides it (on by default), the daily watch limit (if enabled) has not been reached, and both the panel and Herdr window are visible.
- **Instant cutoff & media guard.** The millisecond all watched agents stop working (or one becomes `blocked`, or the daily quota hits, or you switch panel tabs / focus another OS app), the native helper pauses and mutes every `<video>` and `<audio>` element (enforced via an injected `HTMLMediaElement.prototype.play` override + `MutationObserver`), hides the `WKWebView`, increments daily `Agent saves`, and returns focus to Herdr.
- **Connected Sign-In & automatic session detection.** Clicking `Sign in` opens a dedicated titled `520×740` window (`detachedWindow`) sharing the exact same `WKWebsiteDataStore` as the docked panel, with OAuth child popups (`createWebViewWith`) and media strictly paused during sign-in. Once signed in (or after importing Netscape `cookies.txt` / JSON via `Import cookies`), the helper detects active session cookies in `WKHTTPCookieStore` (`tiktok.com`, `instagram.com`, `youtube.com`/`google.com`), hides the `Sign in` button for that platform, and remembers the last feed URL per platform when switching tabs.
- **Playback speed & auto-advance.** Click the speed pill or press `[` / `]` to cycle `1×`, `1.25×`, `1.5×`, `2×`. Enabling `Auto-advance clips` detects clip end or seamless video loop wrap-around and advances automatically.
- **Keyboard shortcuts.** `1`/`2`/`3` switch TikTok / Reels / Shorts, `J`/`K` or `↓`/`↑` skip clips, `Space` pauses/resumes current video, `M` toggles mute (enforced across newly loaded videos), `[` / `]` cycle playback speed, `Backspace` goes back, `R` reloads feed, `O` opens the current clip in the default browser, `Enter` on Lock Screen focuses the finished/blocked agent, `Escape` exits sign-in → settings → panel.

## Built from

- **Mod directory:** `mods/doom-scroll/`
  - `mod.json` — `"place": "none"`, `"title": "Doom Scroll"`, dialog overlay `420×740`, command palette entry `Doom Scroll` → `mod.open { name: "doom-scroll" }`.
  - `main.js` — `DoomScroll` `View` controller, 350 ms timer loop, keyboard shortcuts, `localStorage` prefs/stats/auth persistence, and `View.close()` teardown.
  - `state.js` — pure `evaluateGate()`, `parseCookiesText()`, `normalizePrefs()`, `normalizeStats()`, `panelVisible()`, and formatting helpers.
  - `ui.js` — responsive toolbar, vector SVG icons, Lock Screen, Sign-In view, Settings view, and bottom agent strip.
  - `config.js` — platform URLs/login URLs (`tiktok`, `reels`, `shorts`), playback speeds, daily limits, defaults, and labels.
  - `bridge.js` — macOS helper manager (compiles once via `swiftc -O` to `~/.config/herdr-app/data/doom-scroll/doom-scroll-host`, communicates over `127.0.0.1` with a per-launch random token).
  - `native/doom-scroll-host.swift` — AppKit + WebKit + Network loopback helper with separate `dockedWindow` (borderless, `.normal` level) and `detachedWindow` (Sign-In / floating), `CGWindow` dock tracking, `WKUserScript` media/layout controller, OAuth popups, `POST /cookies` importer, cookie-based auth detector, and 15 s heartbeat watchdog.
  - `icon.svg` & `icons/*.svg` — 24×24 tintable vector glyphs (`volume-on`, `volume-off`, `reload`, `sliders`, `close`, `chevron-up`, `chevron-down`, `chevron-left`, `external`).
- **Optional keybinding snippet (`keys.json`):** maps `ctrl-shift-d` in `global` to `mod.open:doom-scroll`.
- **Host APIs & permissions:** uses `agents`, `appHome`, `checking`, `closeOverlay`, `exec` (macOS only: compiles `native/doom-scroll-host.swift` via `swiftc` into `~/.config/herdr-app/data/doom-scroll/` and launches/stops it), `fetch` (localhost `127.0.0.1` loopback to the companion helper; `WKWebView` loads TikTok/Instagram/YouTube over HTTPS), `layout`, `notify`, `pickFiles` (optional cookie file import), `props`, `readTextFile`, `run`, `settings`, `spaces`, `theme`, `window`. Never mutates terminals or agents.

## Watch out

- **Runtime files outside `mods/`:** `bridge.js` stores the compiled binary, `.sha`, and `host.log` in `~/.config/herdr-app/data/doom-scroll/` — never inside `mods/doom-scroll/`, because writing inside `mods/` triggers Herdr's mod hot-reload watcher.
- **macOS Xcode Command Line Tools:** embedded `WKWebView` requires macOS with `swiftc` installed (`xcode-select --install`); non-macOS systems automatically fall back to External Browser mode.
- **Check safety:** `checking()` guards timers, `exec`, `fetch`, and `localStorage` so `herdr-app check mods/doom-scroll` runs with zero side effects.
- **Layout safety:** Settings and Lock Screen render in-flow inside `doom-stage` (`v_flex().flex_1().min_h(0)`) instead of `.absolute()` + `.overflow_y_scrollbar()`, preventing stage collapse during panel resizing (`280 px`–`900 px`).
- **Docking into a custom layout:** add `{ "id": "doom-scroll", "title": "Doom Scroll", "type": "block", "content": { "mod": "doom-scroll", "props": { "panel": "panel", "stack": "panel-body", "child": "doom-scroll" } } }` to `panel-body` and wire a tab-bar button using `mods/doom-scroll/icon.svg`.

## Done when

1. `herdr-app check mods/doom-scroll` passes with zero errors.
2. `swiftc -O -framework Cocoa -framework WebKit -framework Network mods/doom-scroll/native/doom-scroll-host.swift` compiles cleanly on macOS with zero warnings.
3. Opening **Doom Scroll** via Command Palette (`herdr-app do mod.open --name doom-scroll`), `Ctrl+Shift+D`, or a docked top-bar button displays the Lock Screen while agents are idle, unlocks automatically when an agent enters `working`, scales cleanly from `280 px` to `900 px`, hides `Sign in` once signed in, and locks/mutes immediately when the agent finishes, blocks, or hits the daily quota.
