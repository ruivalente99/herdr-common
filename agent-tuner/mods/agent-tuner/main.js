import { View } from "gpui-kit";
import {
  agents,
  checking,
  closeOverlay,
  focused,
  hc,
  nextCommand,
  openOverlay,
  props,
  run,
  theme,
} from "herdr";
import {
  STORAGE_KEYS,
  canonicalProviderKey,
  getProviderProfile,
  nextEffortStep,
  normalizePrefs,
  parseLiveModelAndEffort,
} from "./providers.js";
import { applyTuningSteps, resolvePrimaryAgent, resolveTargets } from "./dispatch.js";
import { compactTunerView, fullTunerView } from "./ui.js";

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

export default class AgentTuner extends View {
  init(_props, cx) {
    this.prefs = checking() ? normalizePrefs({}) : normalizePrefs(readStorage(STORAGE_KEYS.prefs));
    this.liveInfo = { model: null, effort: null };
    this.lastAddress = null;
    this.lastAction = null;

    if (checking()) return;

    cx.timer.every(5000, (innerCx) => this.refreshLiveInfo(innerCx));
    this.refreshLiveInfo(cx);

    cx.spawn(async (innerCx) => {
      for (;;) {
        const cmd = await nextCommand();
        await this.handleCommand(cmd, innerCx);
      }
    });
  }

  savePrefs() {
    if (!checking()) writeStorage(STORAGE_KEYS.prefs, this.prefs);
  }

  getContextState() {
    const list = agents();
    const foc = focused();
    const primaryAgent = resolvePrimaryAgent(list, foc);
    const detectedKey = primaryAgent ? canonicalProviderKey(primaryAgent) : "claude";
    const activeKey = this.prefs.overrideProvider ?? detectedKey;
    const profile = getProviderProfile(activeKey);
    const targets = resolveTargets({
      agentsList: list,
      focusedInfo: foc,
      scope: this.prefs.scope,
      providerKey: activeKey,
    });
    return { primaryAgent, detectedKey, profile, targets };
  }

  refreshLiveInfo(cx) {
    if (checking()) return;
    const { primaryAgent } = this.getContextState();
    if (!primaryAgent?.address) return;
    const addr = primaryAgent.address;
    this.lastAddress = addr;

    cx.spawn(async (innerCx) => {
      try {
        const res = await hc(["read", addr]);
        if (res?.code !== 0) return;
        const parsed = parseLiveModelAndEffort(res.stdout);
        if (parsed.model !== this.liveInfo.model || parsed.effort !== this.liveInfo.effort) {
          this.liveInfo = parsed;
          innerCx.notify();
        }
      } catch {}
    });
  }

  async dispatchSteps(steps, label, cx) {
    const { targets } = this.getContextState();
    if (!targets.length) {
      this.lastAction = "No active agent terminal";
      cx.notify();
      return;
    }
    const result = await applyTuningSteps(steps, targets, { hc, run });
    this.lastAction = `Sent ${label} → ${result.targets} agent${result.targets === 1 ? "" : "s"}`;
    cx.notify();
    setTimeout(() => this.refreshLiveInfo(cx), 800);
  }

  async handleCommand(cmd, cx) {
    const { profile } = this.getContextState();
    if (cmd === "preset-fast" || cmd === "preset-balanced" || cmd === "preset-deep" || cmd === "preset-max") {
      const id = cmd.replace("preset-", "");
      const preset = profile.presets.find((p) => p.id === id) ?? profile.presets[0];
      if (preset) await this.dispatchSteps(preset.steps, preset.label, cx);
      return;
    }
    if (cmd === "effort-up" || cmd === "effort-down") {
      const step = nextEffortStep(profile, this.liveInfo.effort, cmd === "effort-up" ? 1 : -1);
      if (step) {
        const s = step.command ? { kind: "send", text: step.command } : { kind: "key", keys: step.key };
        this.liveInfo = { ...this.liveInfo, effort: step.id };
        await this.dispatchSteps([s], `Effort ${step.label}`, cx);
      }
      return;
    }
    if (cmd === "compact") {
      const act = profile.actions.find((a) => a.id === "compact");
      if (act) await this.dispatchSteps([act.step], act.label, cx);
      return;
    }
    if (cmd === "cycle-mode") {
      const act = profile.actions.find((a) => a.id === "cycle-mode");
      if (act) await this.dispatchSteps([act.step], act.label, cx);
    }
  }

  render(cx) {
    const t = theme();
    const { primaryAgent, detectedKey, profile, targets } = this.getContextState();

    if (!checking() && primaryAgent?.address && primaryAgent.address !== this.lastAddress) {
      this.refreshLiveInfo(cx);
    }

    if (props()?.compact) {
      return compactTunerView({
        profile,
        liveInfo: this.liveInfo,
        primaryAgent,
        t,
        onOpen: () => openOverlay({
          mod: "agent-tuner",
          kind: "window",
          width: 470,
          height: 580,
          key: "agent-tuner",
          keep: true,
        }),
      });
    }

    const overlayId = props()?.overlay ?? null;
    return fullTunerView({
      t,
      profile,
      detectedKey,
      prefs: this.prefs,
      primaryAgent,
      targetCount: targets.length,
      liveInfo: this.liveInfo,
      lastAction: this.lastAction,
      canClose: Boolean(overlayId),
      onClose: () => {
        if (overlayId) closeOverlay(overlayId);
      },
      onSelectProvider: (overrideProvider) => {
        this.prefs = { ...this.prefs, overrideProvider };
        this.savePrefs();
        cx.notify();
      },
      onToggleScope: () => {
        this.prefs = { ...this.prefs, scope: this.prefs.scope === "space" ? "focused" : "space" };
        this.savePrefs();
        cx.notify();
      },
      onApplyPreset: (preset) => {
        cx.spawn(async (innerCx) => {
          await this.dispatchSteps(preset.steps, preset.label, innerCx);
        });
      },
      onSelectModel: (model) => {
        const step = model.command ? { kind: "send", text: model.command } : { kind: "key", keys: model.key };
        cx.spawn(async (innerCx) => {
          await this.dispatchSteps([step], model.label, innerCx);
        });
      },
      onSelectEffort: (ef) => {
        const step = ef.command ? { kind: "send", text: ef.command } : { kind: "key", keys: ef.key };
        this.liveInfo = { ...this.liveInfo, effort: ef.id };
        cx.spawn(async (innerCx) => {
          await this.dispatchSteps([step], `Effort ${ef.label}`, innerCx);
        });
      },
      onQuickAction: (act) => {
        cx.spawn(async (innerCx) => {
          await this.dispatchSteps([act.step], act.label, innerCx);
        });
      },
    });
  }
}
