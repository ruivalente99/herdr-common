export const STORAGE_KEYS = {
  prefs: "agent-tuner.prefs.v1",
};

export const PROVIDER_PROFILES = {
  claude: {
    key: "claude",
    label: "Claude Code",
    short: "CLAUDE",
    models: [
      { id: "opus", label: "Opus", sub: "Deep reasoning", command: "/model opus" },
      { id: "sonnet", label: "Sonnet", sub: "Balanced speed", command: "/model sonnet" },
      { id: "haiku", label: "Haiku", sub: "Fast & light", command: "/model haiku" },
      { id: "picker", label: "Picker…", sub: "Interactive menu", command: "/model" },
    ],
    efforts: [
      { id: "low", label: "Low", command: "/effort low" },
      { id: "medium", label: "Medium", command: "/effort medium" },
      { id: "high", label: "High", command: "/effort high" },
      { id: "max", label: "Max", command: "/effort max" },
    ],
    presets: [
      { id: "fast", label: "Fast", sub: "Haiku · Low", steps: [{ kind: "send", text: "/model haiku" }, { kind: "send", text: "/effort low" }] },
      { id: "balanced", label: "Balanced", sub: "Sonnet · Med", steps: [{ kind: "send", text: "/model sonnet" }, { kind: "send", text: "/effort medium" }] },
      { id: "deep", label: "Deep", sub: "Opus · High", steps: [{ kind: "send", text: "/model opus" }, { kind: "send", text: "/effort high" }] },
      { id: "max", label: "Max", sub: "Opus · Max", steps: [{ kind: "send", text: "/model opus" }, { kind: "send", text: "/effort max" }] },
    ],
    actions: [
      { id: "cycle-mode", label: "Cycle Mode", tip: "Shift+Tab (Normal / Accept Edits / Plan)", step: { kind: "key", keys: "shift-tab" } },
      { id: "compact", label: "/compact", tip: "Compact conversation context", step: { kind: "send", text: "/compact" } },
      { id: "cost", label: "/cost", tip: "Show session cost breakdown", step: { kind: "send", text: "/cost" } },
      { id: "context", label: "/context", tip: "Inspect context window usage", step: { kind: "send", text: "/context" } },
    ],
  },

  codex: {
    key: "codex",
    label: "Codex",
    short: "CODEX",
    models: [
      { id: "gpt-5.4", label: "GPT-5.4", sub: "Flagship", command: "/model gpt-5.4" },
      { id: "gpt-5.3-codex", label: "5.3 Codex", sub: "Coding", command: "/model gpt-5.3-codex" },
      { id: "o3", label: "o3", sub: "Reasoning", command: "/model o3" },
      { id: "o4-mini", label: "o4-mini", sub: "Fast", command: "/model o4-mini" },
    ],
    efforts: [
      { id: "low", label: "Low", command: "/reasoning low" },
      { id: "medium", label: "Medium", command: "/reasoning medium" },
      { id: "high", label: "High", command: "/reasoning high" },
    ],
    presets: [
      { id: "fast", label: "Fast", sub: "o4-mini · Low", steps: [{ kind: "send", text: "/model o4-mini" }, { kind: "send", text: "/reasoning low" }] },
      { id: "balanced", label: "Balanced", sub: "Codex · Med", steps: [{ kind: "send", text: "/model gpt-5.3-codex" }, { kind: "send", text: "/reasoning medium" }] },
      { id: "deep", label: "Deep", sub: "GPT-5.4 · High", steps: [{ kind: "send", text: "/model gpt-5.4" }, { kind: "send", text: "/reasoning high" }] },
    ],
    actions: [
      { id: "compact", label: "/compact", tip: "Compact conversation context", step: { kind: "send", text: "/compact" } },
      { id: "status", label: "/status", tip: "Show current model & session info", step: { kind: "send", text: "/status" } },
      { id: "diff", label: "/diff", tip: "Show current git diff", step: { kind: "send", text: "/diff" } },
      { id: "picker", label: "/model", tip: "Open interactive model picker", step: { kind: "send", text: "/model" } },
    ],
  },

  pi: {
    key: "pi",
    label: "Pi",
    short: "PI",
    models: [
      { id: "picker", label: "Model Picker", sub: "/model", command: "/model" },
      { id: "next-model", label: "Next Model", sub: "Ctrl+P", key: "ctrl-p" },
    ],
    efforts: [
      { id: "cycle", label: "Cycle Thinking", key: "shift-tab" },
    ],
    presets: [
      { id: "fast", label: "Cycle Think", sub: "Shift+Tab", steps: [{ kind: "key", keys: "shift-tab" }] },
      { id: "balanced", label: "Next Model", sub: "Ctrl+P", steps: [{ kind: "key", keys: "ctrl-p" }] },
      { id: "deep", label: "Model Menu", sub: "/model", steps: [{ kind: "send", text: "/model" }] },
    ],
    actions: [
      { id: "cycle-mode", label: "Thinking ↻", tip: "Shift+Tab cycles thinking level", step: { kind: "key", keys: "shift-tab" } },
      { id: "compact", label: "/compact", tip: "Compact session context", step: { kind: "send", text: "/compact" } },
      { id: "tree", label: "/tree", tip: "Open session branch tree", step: { kind: "send", text: "/tree" } },
      { id: "settings", label: "/settings", tip: "Open Pi settings", step: { kind: "send", text: "/settings" } },
    ],
  },

  gemini: {
    key: "gemini",
    label: "Gemini CLI",
    short: "GEMINI",
    models: [
      { id: "gemini-2.5-pro", label: "2.5 Pro", sub: "Deep coding", command: "/model gemini-2.5-pro" },
      { id: "gemini-2.5-flash", label: "2.5 Flash", sub: "Fast", command: "/model gemini-2.5-flash" },
      { id: "picker", label: "Picker…", sub: "/model", command: "/model" },
    ],
    efforts: [],
    presets: [
      { id: "fast", label: "Fast", sub: "2.5 Flash", steps: [{ kind: "send", text: "/model gemini-2.5-flash" }] },
      { id: "balanced", label: "Picker", sub: "/model", steps: [{ kind: "send", text: "/model" }] },
      { id: "deep", label: "Deep", sub: "2.5 Pro", steps: [{ kind: "send", text: "/model gemini-2.5-pro" }] },
    ],
    actions: [
      { id: "compact", label: "/compress", tip: "Compress conversation history", step: { kind: "send", text: "/compress" } },
      { id: "stats", label: "/stats", tip: "Show token & session stats", step: { kind: "send", text: "/stats" } },
      { id: "clear", label: "/clear", tip: "Clear session", step: { kind: "send", text: "/clear" } },
    ],
  },

  antigravity: {
    key: "antigravity",
    label: "Antigravity",
    short: "AGY",
    models: [
      { id: "picker", label: "Model…", sub: "/model", command: "/model" },
    ],
    efforts: [],
    presets: [
      { id: "fast", label: "Compact", sub: "/compact", steps: [{ kind: "send", text: "/compact" }] },
      { id: "balanced", label: "Plan", sub: "/plan", steps: [{ kind: "send", text: "/plan" }] },
      { id: "deep", label: "Boost", sub: "/boost", steps: [{ kind: "send", text: "/boost" }] },
    ],
    actions: [
      { id: "compact", label: "/compact", tip: "Compact context window", step: { kind: "send", text: "/compact" } },
      { id: "plan", label: "/plan", tip: "Switch into planning mode", step: { kind: "send", text: "/plan" } },
      { id: "boost", label: "/boost", tip: "Enable deep reasoning boost", step: { kind: "send", text: "/boost" } },
      { id: "grill", label: "/grill-me", tip: "Interactive design interview", step: { kind: "send", text: "/grill-me" } },
    ],
  },

  opencode: {
    key: "opencode",
    label: "OpenCode",
    short: "OPENCODE",
    models: [
      { id: "picker", label: "Models…", sub: "/models", command: "/models" },
    ],
    efforts: [],
    presets: [
      { id: "fast", label: "Models", sub: "/models", steps: [{ kind: "send", text: "/models" }] },
      { id: "balanced", label: "Compact", sub: "/compact", steps: [{ kind: "send", text: "/compact" }] },
      { id: "deep", label: "Cycle Agent", sub: "Tab", steps: [{ kind: "key", keys: "tab" }] },
    ],
    actions: [
      { id: "cycle-mode", label: "Cycle Mode", tip: "Tab switches Build / Plan mode", step: { kind: "key", keys: "tab" } },
      { id: "compact", label: "/compact", tip: "Compact conversation context", step: { kind: "send", text: "/compact" } },
      { id: "undo", label: "/undo", tip: "Undo last change", step: { kind: "send", text: "/undo" } },
      { id: "models", label: "/models", tip: "Open models selector", step: { kind: "send", text: "/models" } },
    ],
  },
};

export const PROVIDER_ORDER = ["claude", "codex", "antigravity", "pi", "gemini", "opencode"];

export function canonicalProviderKey(agent) {
  const candidates = [
    agent?.program?.key,
    agent?.app,
    agent?.program?.name,
  ]
    .filter(Boolean)
    .map((v) => String(v).trim().toLowerCase());

  for (const c of candidates) {
    if (c.includes("claude")) return "claude";
    if (c.includes("codex") || c.includes("openai")) return "codex";
    if (c === "agy" || c.includes("antigravity")) return "antigravity";
    if (c === "pi") return "pi";
    if (c.includes("gemini")) return "gemini";
    if (c.includes("opencode")) return "opencode";
  }
  return "claude";
}

export function getProviderProfile(key) {
  return PROVIDER_PROFILES[key] ?? PROVIDER_PROFILES.claude;
}

export function parseLiveModelAndEffort(screenText) {
  const raw = String(screenText ?? "");
  const lines = raw.split("\n").filter((l) => l.trim()).slice(-14).reverse();

  let model = null;
  let effort = null;

  for (const line of lines) {
    if (!model) {
      const m =
        line.match(/\b((?:Opus|Sonnet|Haiku)\s+\d+(?:\.\d+)?)\b/i)
        ?? line.match(/\b(gpt-[\w.-]+|o3(?:-mini)?|o4-mini|gemini-[\w.-]+)\b/i);
      if (m) model = m[1];
    }
    if (!effort) {
      const e =
        line.match(/\b(low|medium|high|max|minimal|xhigh)\s+effort\b/i)
        ?? line.match(/\beffort[:\s]+(low|medium|high|max)\b/i)
        ?? line.match(/\breasoning[:\s]+(low|medium|high)\b/i);
      if (e) effort = e[1].toLowerCase();
    }
  }
  return { model, effort };
}

export function nextEffortStep(profile, currentEffort, delta = 1) {
  const list = Array.isArray(profile?.efforts) ? profile.efforts : [];
  if (!list.length) return null;
  if (list.length === 1) return list[0];
  const idx = list.findIndex((e) => e.id === String(currentEffort ?? "").toLowerCase());
  const base = idx >= 0 ? idx : Math.min(1, list.length - 1);
  const nextIdx = Math.max(0, Math.min(list.length - 1, base + (delta >= 0 ? 1 : -1)));
  return list[nextIdx];
}

export function normalizePrefs(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  return {
    scope: src.scope === "space" ? "space" : "focused",
    overrideProvider: PROVIDER_PROFILES[src.overrideProvider] ? src.overrideProvider : null,
  };
}
