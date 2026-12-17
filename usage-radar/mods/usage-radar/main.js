import { View } from "gpui-kit";
import {
  agents,
  appHome,
  checking,
  closeOverlay,
  exec,
  home,
  nextCommand,
  notify,
  openOverlay,
  playSound,
  props,
  theme,
} from "herdr";
import {
  BUDGET_PRESETS,
  DEFAULTS,
  STORAGE_KEYS,
  nextPeriodId,
  normalizePrefs,
} from "./config.js";
import {
  activeAgentLoad,
  budgetState,
  emptyScanResult,
  parseScannerOutput,
} from "./state.js";
import { compactUsageView, fullUsageView } from "./ui.js";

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

export default class UsageRadar extends View {
  init(_props, cx) {
    this.prefs = checking() ? normalizePrefs({}) : normalizePrefs(readStorage(STORAGE_KEYS.prefs));
    this.scan = emptyScanResult();
    this.scanning = false;
    this.lastError = null;
    this.autoSwitchedOnce = false;

    if (checking()) return;

    cx.timer.every(DEFAULTS.refreshIntervalMs, (innerCx) => this.runScan(innerCx));
    this.runScan(cx);

    cx.spawn(async (innerCx) => {
      for (;;) {
        const cmd = await nextCommand();
        if (cmd === "refresh") {
          this.runScan(innerCx);
        } else if (cmd === "cycle-period") {
          this.prefs = { ...this.prefs, period: nextPeriodId(this.prefs.period) };
          this.savePrefs();
          innerCx.notify();
        }
      }
    });
  }

  savePrefs() {
    if (!checking()) writeStorage(STORAGE_KEYS.prefs, this.prefs);
  }

  maybeNotifyBudget() {
    if (checking() || !this.prefs.alertEnabled) return;
    const todayCost = this.scan?.periods?.today?.costUsd ?? 0;
    const bud = budgetState(todayCost, this.prefs.dailyBudgetUsd);
    if (bud.level !== "exceeded") return;

    const todayKey = new Date().toISOString().slice(0, 10);
    if (readStorage(STORAGE_KEYS.alertDay) === todayKey) return;
    writeStorage(STORAGE_KEYS.alertDay, todayKey);
    notify({
      title: "Usage Radar: Daily budget reached",
      body: `Estimated spend today ($${todayCost.toFixed(2)}) exceeded your $${this.prefs.dailyBudgetUsd} limit.`,
      level: "warning",
      timeout: 7000,
    });
    try {
      playSound("blocked");
    } catch {}
  }

  runScan(cx) {
    if (checking() || this.scanning) return;
    this.scanning = true;
    cx.notify();

    cx.spawn(async (innerCx) => {
      try {
        const script = `${appHome()}/mods/usage-radar/scanner.py`;
        const res = await exec("python3", [script, "--home", home(), "--days", "30", "--window-hours", "5"], {
          timeout: 15000,
        });
        if (res.code !== 0) {
          this.lastError = (res.stderr || `exit ${res.code}`).trim().slice(0, 140);
        } else {
          const parsed = parseScannerOutput(res.stdout);
          if (parsed) {
            this.scan = parsed;
            this.lastError = null;
            // If today is empty on initial open but 30d has history, show 30d automatically once.
            if (!this.autoSwitchedOnce && this.prefs.period === "today") {
              this.autoSwitchedOnce = true;
              if ((parsed.periods?.today?.turns ?? 0) === 0 && (parsed.periods?.last30d?.turns ?? 0) > 0) {
                const fallbackPeriod = (parsed.periods?.last7d?.turns ?? 0) > 0 ? "last7d" : "last30d";
                this.prefs = { ...this.prefs, period: fallbackPeriod };
              }
            }
            this.maybeNotifyBudget();
          } else {
            this.lastError = "Invalid scanner JSON output";
          }
        }
      } catch (err) {
        this.lastError = String(err?.message ?? err).slice(0, 140);
      } finally {
        this.scanning = false;
        innerCx.notify();
      }
    });
  }

  render(cx) {
    const t = theme();
    if (props()?.compact) {
      return compactUsageView({
        scan: this.scan,
        prefs: this.prefs,
        t,
        onOpen: () => openOverlay({
          mod: "usage-radar",
          kind: "window",
          width: 520,
          height: 660,
          key: "usage-radar",
          keep: true,
        }),
      });
    }

    const overlayId = props()?.overlay ?? null;
    return fullUsageView({
      t,
      scan: this.scan,
      prefs: this.prefs,
      scanning: this.scanning,
      lastError: this.lastError,
      agentLoad: activeAgentLoad(agents()),
      canClose: Boolean(overlayId),
      onClose: () => {
        if (overlayId) closeOverlay(overlayId);
      },
      onRefresh: () => this.runScan(cx),
      onSelectPeriod: (period) => {
        this.prefs = { ...this.prefs, period };
        this.savePrefs();
        cx.notify();
      },
      onSelectBreakdown: (breakdownTab) => {
        this.prefs = { ...this.prefs, breakdownTab };
        this.savePrefs();
        cx.notify();
      },
      onCycleBudget: () => {
        const idx = BUDGET_PRESETS.indexOf(this.prefs.dailyBudgetUsd);
        const nextBudget = BUDGET_PRESETS[(idx + 1) % BUDGET_PRESETS.length];
        this.prefs = { ...this.prefs, dailyBudgetUsd: nextBudget };
        this.savePrefs();
        cx.notify();
      },
      onToggleAlert: () => {
        this.prefs = { ...this.prefs, alertEnabled: !this.prefs.alertEnabled };
        this.savePrefs();
        cx.notify();
      },
    });
  }
}
