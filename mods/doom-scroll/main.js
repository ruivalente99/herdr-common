import { View } from "gpui-kit";
import { agents, checking, closeOverlay, layout, notify, pickFiles, props, readTextFile, run, settings, spaces, theme, window as hostWindow } from "herdr";
import { NativeBridge } from "./bridge.js";
import { DEFAULT_PREFS, PLATFORMS, PLAYBACK_SPEEDS, STORAGE_KEYS, normalizeDailyLimit, normalizePlatform, normalizeScope, normalizeSpeed } from "./config.js";
import { agentLabel, emptyStats, evaluateGate, normalizePrefs, normalizeStats, panelVisible, parseCookiesText } from "./state.js";
import { doomScrollPanel } from "./ui.js";

const TICK_MS = 350;

function readStorage(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

export default class DoomScroll extends View {
  init(_props, cx) {
    this.focus = cx.focus_handle();
    this.bridge = new NativeBridge();
    this.prefs = checking() ? { ...DEFAULT_PREFS } : normalizePrefs(readStorage(STORAGE_KEYS.prefs));
    this.stats = checking() ? emptyStats() : normalizeStats(readStorage(STORAGE_KEYS.stats));
    const savedAuth = checking() ? null : readStorage(STORAGE_KEYS.auth);
    this.signedIn = {
      tiktok: Boolean(savedAuth?.tiktok),
      reels: Boolean(savedAuth?.reels),
      shorts: Boolean(savedAuth?.shorts),
    };
    this.optionsOpen = false;
    this.loginMode = false;
    this.notice = null;
    this.viewWidth = 368;
    this.viewHeight = 640;
    this.stageSize = { width: 368, height: 566 };
    this.stageBounds = null;
    this.wasUnlocked = false;
    this.unlockedSince = 0;
    this.lastTickAt = Date.now();
    this.lastPersistAt = 0;

    const activeSpace = spaces().find((s) => s.active);
    this.selectedAddress = (
      agents().find((a) => a.focused)
      ?? agents().find((a) => a.space === activeSpace?.id)
      ?? agents()[0]
    )?.address ?? null;

    if (checking()) return;

    cx.timer.every(TICK_MS, (cx) => this.onTick(cx));
  }

  async close() {
    this.persistStats(true);
    await this.bridge.shutdown();
  }

  savePrefs() {
    if (!checking()) writeStorage(STORAGE_KEYS.prefs, this.prefs);
  }

  persistStats(force = false) {
    if (checking()) return;
    const now = Date.now();
    if (!force && now - this.lastPersistAt < 3000) return;
    this.lastPersistAt = now;
    writeStorage(STORAGE_KEYS.stats, this.stats);
  }

  isMac() {
    return hostWindow()?.platform === "macos";
  }

  currentGate() {
    const activeSpace = spaces().find((s) => s.active);
    const w = hostWindow();
    const visible = {
      panelVisible: panelVisible(layout(), props()),
      windowVisible: w ? w.visible !== false : true,
    };
    return evaluateGate(agents(), activeSpace?.id ?? null, this.prefs, this.selectedAddress, visible, this.stats);
  }

  recordStageSize(size, cx) {
    if (!size) return;
    const width = Math.round(size.width);
    const height = Math.round(size.height);
    if (width === this.stageSize.width && height === this.stageSize.height) return;
    this.stageSize = { width, height };
    // Invalidate cached pointer bounds whenever stage dimensions change during resize.
    this.stageBounds = null;
    if (cx && this.isMac() && this.bridge.status === "ready") {
      this.syncBridge(cx, this.currentGate(), true);
    }
  }

  recordStageBounds(bounds, cx) {
    if (!bounds || !bounds.width || !bounds.height) return;
    const next = {
      x: Math.round(bounds.x),
      y: Math.round(bounds.y),
      width: Math.round(bounds.width),
      height: Math.round(bounds.height),
    };
    const prev = this.stageBounds;
    if (prev && prev.x === next.x && prev.y === next.y && prev.width === next.width && prev.height === next.height) {
      return;
    }
    this.stageBounds = next;
    if (cx && this.isMac() && this.bridge.status === "ready") {
      this.syncBridge(cx, this.currentGate(), true);
    }
  }

  computeStageFrame() {
    const zoom = Number(settings()?.zoom) || 1;
    let winBounds = null;
    try {
      winBounds = globalThis.window?.bounds?.() ?? null;
    } catch {}
    if (!winBounds) return null;

    const rightInset = Math.round(8 * zoom);
    const bottomInset = Math.round((28 + 8 + 38) * zoom);
    const isOverlay = Boolean(props()?.overlay);

    if (
      this.stageBounds
      && Math.abs(this.stageBounds.width - this.stageSize.width) <= 4
      && Math.abs(this.stageBounds.height - this.stageSize.height) <= 4
    ) {
      return {
        x: Math.round(winBounds.x + this.stageBounds.x),
        y: Math.round(winBounds.y + this.stageBounds.y),
        width: Math.round(this.stageBounds.width),
        height: Math.round(this.stageBounds.height),
        rightInset: Math.max(0, Math.round(winBounds.width - (this.stageBounds.x + this.stageBounds.width))),
        bottomInset: Math.max(0, Math.round(winBounds.height - (this.stageBounds.y + this.stageBounds.height))),
        isOverlay,
      };
    }

    const stageW = Math.max(200, Math.round(this.stageSize.width || 368 * zoom));
    const stageH = Math.max(200, Math.round(this.stageSize.height || 540 * zoom));
    if (isOverlay) {
      return {
        x: Math.round(winBounds.x + (winBounds.width - stageW) / 2),
        y: Math.round(winBounds.y + (winBounds.height - stageH) / 2),
        width: stageW,
        height: stageH,
        isOverlay: true,
      };
    }

    // Docked in Herdr's right-hand `panel-body` (work-body padding 8px, status bar 28px, bottom strip 38px)
    return {
      x: Math.round(winBounds.x + winBounds.width - rightInset - stageW),
      y: Math.round(winBounds.y + winBounds.height - bottomInset - stageH),
      width: stageW,
      height: stageH,
      rightInset,
      bottomInset,
      isOverlay: false,
    };
  }

  onTick(cx) {
    const now = Date.now();
    const dt = Math.min(2000, Math.max(0, now - this.lastTickAt));
    this.lastTickAt = now;
    this.stats = normalizeStats(this.stats, now);

    const gate = this.currentGate();
    const unlocked = gate.unlocked;

    if (unlocked && !this.wasUnlocked) {
      this.unlockedSince = now;
      this.stats.unlocks += 1;
      this.persistStats(true);
    } else if (!unlocked && this.wasUnlocked) {
      const waitMs = now - this.unlockedSince;
      if (waitMs > this.stats.longestWaitMs) this.stats.longestWaitMs = waitMs;
      if (gate.reason === "done" || gate.reason === "blocked" || gate.reason === "idle") {
        this.stats.saves += 1;
        if (this.prefs.useExternalBrowser && gate.focusAgent) {
          try {
            notify({
              title: gate.reason === "blocked" ? "Agent needs you" : "Agent finished",
              body: `${agentLabel(gate.focusAgent)} — Doom Scroll locked`,
              level: gate.reason === "blocked" ? "warning" : "success",
              action: { name: "agent.focus", args: { terminal: gate.focusAgent.address } },
            });
          } catch {}
        }
      }
      this.unlockedSince = 0;
      this.persistStats(true);
    } else if (unlocked) {
      this.stats.watchMs += dt;
      const waitMs = now - this.unlockedSince;
      if (waitMs > this.stats.longestWaitMs) this.stats.longestWaitMs = waitMs;
      this.persistStats(false);
    }

    const transitioned = unlocked !== this.wasUnlocked;
    this.wasUnlocked = unlocked;

    if (this.isMac()) {
      this.syncBridge(cx, gate, transitioned);
    }
    if (transitioned || unlocked) cx.notify();
  }

  applyAuthSnapshot(next) {
    if (!next || typeof next !== "object") return false;
    const updated = {
      tiktok: Boolean(next.tiktok),
      reels: Boolean(next.reels),
      shorts: Boolean(next.shorts),
    };
    if (
      updated.tiktok === this.signedIn.tiktok
      && updated.reels === this.signedIn.reels
      && updated.shorts === this.signedIn.shorts
    ) {
      return false;
    }
    this.signedIn = updated;
    if (!checking()) writeStorage(STORAGE_KEYS.auth, this.signedIn);
    return true;
  }

  syncBridge(cx, gate, force = false) {
    if (checking()) return;
    const platform = PLATFORMS[this.prefs.platform];
    const inLogin = this.loginMode && this.isMac() && !this.prefs.useExternalBrowser;
    const shouldShow = inLogin || (gate.unlocked && !this.optionsOpen && !this.prefs.useExternalBrowser);
    const w = hostWindow();
    const payload = {
      locked: inLogin ? true : (!gate.unlocked || this.prefs.useExternalBrowser),
      visible: shouldShow,
      loginMode: inLogin,
      herdrActive: w ? w.active !== false : true,
      url: inLogin ? (platform.loginUrl ?? platform.url) : platform.url,
      platform: platform.id,
      muted: this.prefs.muted,
      playbackSpeed: this.prefs.playbackSpeed,
      autoAdvance: this.prefs.autoAdvance,
      floating: this.prefs.floating,
      frame: this.computeStageFrame(),
    };

    if (shouldShow && this.bridge.status === "idle") {
      cx.spawn(async (cx) => {
        const ok = await this.bridge.ensureStarted(() => cx.notify());
        if (ok) {
          const res = await this.bridge.syncState(payload, true);
          this.applyAuthSnapshot(res?.signedIn);
        }
        cx.notify();
      });
      return;
    }

    if (this.bridge.status === "ready") {
      cx.spawn(async (cx) => {
        const res = await this.bridge.syncState(payload, force);
        const authChanged = this.applyAuthSnapshot(res?.signedIn);
        if (res?.loginClosed && this.loginMode) {
          this.loginMode = false;
          this.notice = this.signedIn[platform.id]
            ? `Signed in to ${platform.name} — session saved in player.`
            : `Closed ${platform.name} sign-in window.`;
          this.syncBridge(cx, this.currentGate(), true);
          cx.notify();
          return;
        }
        if (authChanged || this.bridge.status !== "ready") cx.notify();
      });
    }
  }

  setPlatform(id, cx) {
    this.prefs.platform = normalizePlatform(id);
    this.savePrefs();
    this.syncBridge(cx, this.currentGate(), true);
    cx.notify();
  }

  setScope(scope, cx) {
    this.prefs.scope = normalizeScope(scope);
    this.savePrefs();
    this.syncBridge(cx, this.currentGate(), true);
    cx.notify();
  }

  toggleLockOnBlocked(cx) {
    this.prefs.lockOnBlocked = !this.prefs.lockOnBlocked;
    this.savePrefs();
    this.syncBridge(cx, this.currentGate(), true);
    cx.notify();
  }

  toggleMute(cx) {
    this.prefs.muted = !this.prefs.muted;
    this.savePrefs();
    this.syncBridge(cx, this.currentGate(), true);
    cx.notify();
  }

  cycleSpeed(delta, cx) {
    const idx = PLAYBACK_SPEEDS.indexOf(normalizeSpeed(this.prefs.playbackSpeed));
    const nextIdx = (idx + delta + PLAYBACK_SPEEDS.length) % PLAYBACK_SPEEDS.length;
    this.prefs.playbackSpeed = PLAYBACK_SPEEDS[nextIdx];
    this.savePrefs();
    this.syncBridge(cx, this.currentGate(), true);
    cx.notify();
  }

  toggleAutoAdvance(cx) {
    this.prefs.autoAdvance = !this.prefs.autoAdvance;
    this.savePrefs();
    this.syncBridge(cx, this.currentGate(), true);
    cx.notify();
  }

  setDailyLimit(minutes, cx) {
    this.prefs.dailyLimitMin = normalizeDailyLimit(minutes);
    this.savePrefs();
    this.syncBridge(cx, this.currentGate(), true);
    cx.notify();
  }

  goBack(cx) {
    const gate = this.currentGate();
    if (!gate.unlocked || this.bridge.status !== "ready") return;
    cx.spawn(async () => {
      await this.bridge.command("back");
    });
  }

  clearCookies(cx) {
    if (checking() || !this.isMac()) return;
    cx.spawn(async (cx) => {
      const ok = this.bridge.status === "ready"
        ? await this.bridge.command("clear-cookies")
        : false;
      if (ok) {
        this.applyAuthSnapshot({ tiktok: false, reels: false, shorts: false });
      }
      this.notice = ok
        ? "Cleared embedded player session & cookies."
        : "Start the embedded player first to clear its cookies.";
      cx.notify();
    });
  }

  toggleFloating(cx) {
    this.prefs.floating = !this.prefs.floating;
    this.savePrefs();
    this.syncBridge(cx, this.currentGate(), true);
    cx.notify();
  }

  toggleExternalBrowser(cx) {
    this.prefs.useExternalBrowser = !this.prefs.useExternalBrowser;
    if (this.prefs.useExternalBrowser) this.loginMode = false;
    this.savePrefs();
    this.syncBridge(cx, this.currentGate(), true);
    cx.notify();
  }

  toggleLoginWindow(cx) {
    if (!this.isMac() || this.prefs.useExternalBrowser) {
      this.openLoginExternal(cx);
      return;
    }
    this.loginMode = !this.loginMode;
    this.optionsOpen = false;
    const platform = PLATFORMS[this.prefs.platform];
    this.notice = this.loginMode
      ? `Sign-in window opened for ${platform.name} (same session as the panel). Close it when done.`
      : `Returned to ${platform.name} feed with your saved session.`;
    this.syncBridge(cx, this.currentGate(), true);
    cx.notify();
  }

  openLoginExternal(cx) {
    const platform = PLATFORMS[this.prefs.platform];
    const url = platform.loginUrl ?? platform.url;
    try {
      cx.open_url(url);
      this.notice = `Opened ${platform.name} in your external browser. Note: external browsers keep separate cookies — use Sign in or Import cookies for the embedded player.`;
    } catch {
      this.notice = `Could not open ${platform.name} sign-in URL.`;
    }
    cx.notify();
  }

  importCookies(cx) {
    if (checking() || typeof pickFiles !== "function" || typeof readTextFile !== "function") return;
    cx.spawn(async (cx) => {
      try {
        const picked = await pickFiles({ prompt: "Import cookies (.txt / .json)", multiple: false });
        if (!picked || !picked.length) return;
        const raw = await readTextFile(picked[0]);
        const cookies = parseCookiesText(raw ?? "");
        if (!cookies.length) {
          this.notice = "No valid cookies found in that file (.txt or .json).";
          cx.notify();
          return;
        }
        const res = await this.bridge.importCookies(cookies);
        this.notice = res.ok
          ? `Imported ${res.imported} cookies into embedded player.`
          : "Could not import cookies into embedded player.";
      } catch {
        this.notice = "Cookie import cancelled or failed.";
      }
      cx.notify();
    });
  }

  toggleOptions(cx) {
    this.optionsOpen = !this.optionsOpen;
    this.syncBridge(cx, this.currentGate(), true);
    cx.notify();
  }

  stepClip(direction, cx) {
    const gate = this.currentGate();
    if (!gate.unlocked) return;
    this.stats.scrolls += 1;
    this.persistStats(false);
    if (this.bridge.status === "ready") {
      cx.spawn(async () => {
        await this.bridge.command(direction > 0 ? "next" : "prev");
      });
    }
    cx.notify();
  }

  reloadFeed(cx) {
    const gate = this.currentGate();
    if (!gate.unlocked || this.bridge.status !== "ready") return;
    cx.spawn(async () => {
      await this.bridge.command("reload");
    });
  }

  togglePause(cx) {
    const gate = this.currentGate();
    if (!gate.unlocked || this.bridge.status !== "ready") return;
    cx.spawn(async () => {
      await this.bridge.command("toggle-pause");
    });
  }

  openCurrentInBrowser(cx) {
    const gate = this.currentGate();
    if (!gate.unlocked) return;
    if (this.isMac() && !this.prefs.useExternalBrowser && this.bridge.status === "ready") {
      cx.spawn(async () => {
        await this.bridge.command("open-current");
      });
      return;
    }
    this.openExternal(cx);
  }

  restartBridge(cx) {
    this.optionsOpen = false;
    cx.spawn(async (cx) => {
      await this.bridge.restart(() => cx.notify());
      this.syncBridge(cx, this.currentGate(), true);
      cx.notify();
    });
  }

  resetStats(cx) {
    this.stats = emptyStats();
    this.persistStats(true);
    cx.notify();
  }

  openExternal(cx) {
    const gate = this.currentGate();
    if (!gate.unlocked) return;
    const url = PLATFORMS[this.prefs.platform].url;
    try { cx.open_url(url); } catch {}
  }

  focusAgent(address) {
    if (!address) return;
    run("agent.focus", { terminal: address });
  }

  selectAgent(direction, cx) {
    const list = agents();
    if (!list.length) return;
    const current = list.findIndex((a) => a.address === this.selectedAddress);
    const index = current < 0 ? (direction > 0 ? -1 : 0) : current;
    this.selectedAddress = list[(index + direction + list.length) % list.length].address;
    this.syncBridge(cx, this.currentGate(), true);
    cx.notify();
  }

  dismiss() {
    if (props()?.overlay) closeOverlay(props().overlay);
    else if (props()?.panel) run("layout.hide", { id: props().panel });
  }

  keyDown(event, cx) {
    if (event.modifiers?.control || event.modifiers?.platform || event.modifiers?.alt) return;
    const key = String(event.key ?? event.keystroke).toLowerCase().replace(/^arrow/, "");
    if (key === "escape") {
      if (this.loginMode) this.toggleLoginWindow(cx);
      else if (this.optionsOpen) this.toggleOptions(cx);
      else this.dismiss();
    } else if (key === "enter") {
      const gate = this.currentGate();
      if (!gate.unlocked && gate.focusAgent) this.focusAgent(gate.focusAgent.address);
    } else if (key === " " || key === "space") {
      this.togglePause(cx);
    } else if (key === "j" || key === "down") {
      this.stepClip(1, cx);
    } else if (key === "k" || key === "up") {
      this.stepClip(-1, cx);
    } else if (key === "m") {
      this.toggleMute(cx);
    } else if (key === "r") {
      this.reloadFeed(cx);
    } else if (key === "o") {
      this.openCurrentInBrowser(cx);
    } else if (key === "]") {
      this.cycleSpeed(1, cx);
    } else if (key === "[") {
      this.cycleSpeed(-1, cx);
    } else if (key === "backspace") {
      this.goBack(cx);
    } else if (key === "1") {
      this.setPlatform("tiktok", cx);
    } else if (key === "2") {
      this.setPlatform("reels", cx);
    } else if (key === "3") {
      this.setPlatform("shorts", cx);
    } else {
      return;
    }
    cx.stop_propagation();
  }

  render() {
    const t = theme();
    const gate = this.currentGate();
    const list = agents();
    const platform = PLATFORMS[this.prefs.platform];
    const sessionMs = gate.unlocked && this.unlockedSince ? Date.now() - this.unlockedSince : 0;

    return doomScrollPanel(this, {
      t,
      gate,
      platform,
      stats: this.stats,
      sessionMs,
      notice: this.notice,
      signedIn: this.signedIn,
      overlay: Boolean(props()?.overlay),
      isMac: this.isMac(),
      bridgeStatus: this.bridge.status,
      bridgeError: this.bridge.error,
      canSwitch: list.length > 1,
    });
  }
}
